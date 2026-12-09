"""Local administrator authentication, independent of HTTP handlers."""

import hashlib
import hmac
import re
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import cache
from uuid import UUID

import pyotp
from cryptography.fernet import Fernet, InvalidToken
from pwdlib import PasswordHash
from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import AdminSettings
from app.models import (
    AdminAuditEvent,
    AdminLoginBucket,
    AdminRecoveryCode,
    AdminRole,
    AdminSession,
    AdminUser,
)
from app.schemas.auth import AdminIdentity, LoginRequest, LoginResponse, SessionInfo
from app.security import get_settings

PERMISSIONS: dict[AdminRole, frozenset[str]] = {
    "admin": frozenset(
        {
            "accounts",
            "audit",
            "inquiries",
            "publications",
            "publication_deletion",
            "media",
            "newsletter",
            "newsletter_deletion",
            "careers",
            "career_deletion",
            "application_deletion",
        }
    ),
    "editor": frozenset({"publications", "media"}),
    "marketing": frozenset({"newsletter"}),
    "recruiter": frozenset({"careers"}),
}
LOGIN_WINDOW = timedelta(minutes=15)
TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")
password_hasher = PasswordHash.recommended()
get_admin_settings = cache(AdminSettings)


def now() -> datetime:
    return datetime.now(UTC)


class AuthError(Exception):
    def __init__(self, status_code: int = 401) -> None:
        self.status_code = status_code
        super().__init__("Administrator authentication refused")


@dataclass(frozen=True)
class AuthContext:
    session_id: UUID
    info: SessionInfo


def token_hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def cipher() -> Fernet:
    key = get_admin_settings().admin_encryption_key
    if key is None:
        raise AuthError(503)
    try:
        return Fernet(key.get_secret_value().encode())
    except (ValueError, TypeError) as error:
        raise AuthError(503) from error


@cache
def dummy_password_hash() -> str:
    # Unknown accounts still perform a real password verification.
    return password_hasher.hash(secrets.token_urlsafe(32))


def identity(user: AdminUser) -> AdminIdentity:
    return AdminIdentity(
        id=user.id,
        username=user.username,
        role=user.role,
        permissions=sorted(PERMISSIONS.get(user.role, frozenset())),
    )


def require_permission(context: AuthContext, permission: str) -> None:
    if permission not in context.info.user.permissions:
        raise AuthError(403)


def record_login_attempt(session: Session, username: str, network_hash: str) -> None:
    settings = get_admin_settings()
    key = get_settings().api_token.get_secret_value().encode()
    account_hash = hmac.new(key, username.encode(), hashlib.sha256).hexdigest()
    buckets = [
        (f"network:{network_hash}", settings.admin_login_network_limit),
        (f"account:{account_hash}", settings.admin_login_account_limit),
    ]
    timestamp = now()
    limited = False
    with session.begin():
        session.execute(
            delete(AdminLoginBucket).where(
                AdminLoginBucket.started_at < timestamp - timedelta(days=1)
            )
        )
        # Always lock network then account. A blocked network cannot allocate unlimited buckets.
        for bucket_key, maximum in buckets:
            session.execute(
                insert(AdminLoginBucket)
                .values(key=bucket_key, started_at=timestamp, attempts=0)
                .on_conflict_do_nothing()
            )
            bucket = session.scalar(
                select(AdminLoginBucket).where(AdminLoginBucket.key == bucket_key).with_for_update()
            )
            if bucket.started_at <= timestamp - LOGIN_WINDOW:
                bucket.started_at = timestamp
                bucket.attempts = 0
            limited = bucket.attempts >= maximum
            bucket.attempts = min(bucket.attempts + 1, maximum + 1)
            if limited:
                break
    if limited:
        raise AuthError(429)


def totp_counter(secret: str, code: str, timestamp: datetime, last_counter: int) -> int | None:
    if not re.fullmatch(r"[0-9]{6}", code):
        return None
    current = int(timestamp.timestamp()) // 30
    totp = pyotp.TOTP(secret)
    for counter in range(current - 1, current + 2):
        if counter > last_counter and hmac.compare_digest(totp.at(counter * 30), code):
            return counter
    return None


def revoke_sessions(session: Session, user_id: UUID, timestamp: datetime) -> None:
    session.execute(
        update(AdminSession)
        .where(AdminSession.user_id == user_id, AdminSession.revoked_at.is_(None))
        .values(revoked_at=timestamp)
    )


def consume_factor(
    session: Session, user: AdminUser, code: str, timestamp: datetime
) -> bool | None:
    """Return recovery usage, or None for an invalid factor. The user row must be locked."""
    try:
        secret = cipher().decrypt(user.totp_ciphertext.encode()).decode()
    except InvalidToken as error:
        raise AuthError(503) from error
    counter = totp_counter(secret, code, timestamp, user.last_totp_counter)
    if counter is not None:
        user.last_totp_counter = counter
        return False
    normalized = code.replace("-", "").replace(" ", "").lower()
    if not re.fullmatch(r"[a-f0-9]{32}", normalized):
        return None
    recovery = session.scalar(
        select(AdminRecoveryCode)
        .where(
            AdminRecoveryCode.user_id == user.id,
            AdminRecoveryCode.code_hash == token_hash(normalized),
            AdminRecoveryCode.used_at.is_(None),
        )
        .with_for_update()
    )
    if recovery is None:
        return None
    recovery.used_at = timestamp
    revoke_sessions(session, user.id, timestamp)
    session.add(AdminAuditEvent(actor_id=user.id, action="recovery_used"))
    return True


def login(
    session: Session, data: LoginRequest, network_hash: str, previous_token: str = ""
) -> LoginResponse:
    cipher()  # Fail closed when administrator encryption is not configured.
    record_login_attempt(session, data.username, network_hash)
    timestamp = now()
    result = None
    with session.begin():
        user = session.scalar(
            select(AdminUser).where(AdminUser.username == data.username).with_for_update()
        )
        stored_hash = user.password_hash if user else dummy_password_hash()
        valid_password, upgraded_hash = password_hasher.verify_and_update(
            data.password.get_secret_value(), stored_hash
        )
        factor = None
        if user and user.is_active and valid_password:
            factor = consume_factor(session, user, data.code.get_secret_value().strip(), timestamp)
        if factor is None:
            session.add(AdminAuditEvent(actor_id=user.id if user else None, action="login_failed"))
        else:
            if upgraded_hash:
                user.password_hash = upgraded_hash
            if previous_token:
                session.execute(
                    update(AdminSession)
                    .where(
                        AdminSession.user_id == user.id,
                        AdminSession.token_hash == token_hash(previous_token),
                        AdminSession.revoked_at.is_(None),
                    )
                    .values(revoked_at=timestamp)
                )
            token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
            expires = timestamp + timedelta(hours=get_admin_settings().admin_session_hours)
            session.add(
                AdminSession(
                    user_id=user.id,
                    token_hash=token_hash(token),
                    csrf_hash=token_hash(csrf),
                    created_at=timestamp,
                    last_seen_at=timestamp,
                    expires_at=expires,
                    recovery_used=factor,
                )
            )
            session.add(AdminAuditEvent(actor_id=user.id, action="login_succeeded"))
            result = LoginResponse(
                user=identity(user),
                created_at=timestamp,
                expires_at=expires,
                recovery_used=factor,
                session_token=token,
                csrf_token=csrf,
            )
    if result is None:
        raise AuthError()
    return result


def authenticate(session: Session, token: str, csrf: str | None = None) -> AuthContext:
    if not TOKEN_PATTERN.fullmatch(token):
        raise AuthError()
    timestamp = now()
    with session.begin():
        # Lock the user first, as login and account maintenance do.
        user_id = session.scalar(
            select(AdminSession.user_id).where(AdminSession.token_hash == token_hash(token))
        )
        if user_id is None:
            raise AuthError()
        user = session.scalar(select(AdminUser).where(AdminUser.id == user_id).with_for_update())
        current = session.scalar(
            select(AdminSession)
            .where(AdminSession.token_hash == token_hash(token))
            .with_for_update()
        )
        idle = timedelta(minutes=get_admin_settings().admin_idle_minutes)
        if (
            not user
            or not user.is_active
            or not current
            or current.revoked_at is not None
            or current.expires_at <= timestamp
            or current.last_seen_at <= timestamp - idle
        ):
            raise AuthError()
        if csrf is not None and (
            not TOKEN_PATTERN.fullmatch(csrf)
            or not hmac.compare_digest(current.csrf_hash, token_hash(csrf))
        ):
            raise AuthError(403)
        current.last_seen_at = timestamp
        return AuthContext(
            current.id,
            SessionInfo(
                user=identity(user),
                created_at=current.created_at,
                expires_at=current.expires_at,
                recovery_used=current.recovery_used,
            ),
        )


def logout(session: Session, context: AuthContext, *, all_sessions: bool = False) -> None:
    with session.begin():
        if all_sessions:
            revoke_sessions(session, context.info.user.id, now())
        else:
            session.execute(
                update(AdminSession)
                .where(AdminSession.id == context.session_id)
                .values(revoked_at=now())
            )
        session.add(
            AdminAuditEvent(
                actor_id=context.info.user.id, action="logout_all" if all_sessions else "logout"
            )
        )
