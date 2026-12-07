"""Account maintenance available only to a local operator with database access."""

import secrets
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import AdminAuditEvent, AdminRecoveryCode, AdminRole, AdminUser
from app.services.auth import cipher, now, password_hasher, revoke_sessions, token_hash


def validate_password(password: str) -> None:
    if not 15 <= len(password) <= 128:
        raise ValueError("Use a password of 15 to 128 characters")


def replace_factor(session: Session, user: AdminUser, secret: str, counter: int) -> list[str]:
    user.totp_ciphertext = cipher().encrypt(secret.encode()).decode()
    user.last_totp_counter = counter
    session.execute(delete(AdminRecoveryCode).where(AdminRecoveryCode.user_id == user.id))
    codes = [secrets.token_hex(16) for _ in range(10)]
    session.add_all(
        [AdminRecoveryCode(user_id=user.id, code_hash=token_hash(code)) for code in codes]
    )
    revoke_sessions(session, user.id, now())
    return ["-".join(code[i : i + 8] for i in range(0, 32, 8)) for code in codes]


def create_account(
    session: Session,
    username: str,
    password: str,
    secret: str,
    counter: int,
    role: AdminRole,
) -> list[str]:
    validate_password(password)
    with session.begin():
        user = AdminUser(
            username=username,
            password_hash=password_hasher.hash(password),
            totp_ciphertext="",
            role=role,
        )
        session.add(user)
        session.flush()
        codes = replace_factor(session, user, secret, counter)
        session.add(AdminAuditEvent(actor_id=user.id, action="account_created"))
    return codes


def maintain_account(
    session: Session,
    username: str,
    action: str,
    *,
    password: str = "",
    secret: str = "",
    counter: int = -1,
    role: AdminRole | None = None,
) -> list[str]:
    codes: list[str] = []
    with session.begin():
        # Serialize maintenance that could remove the last active administrator.
        session.execute(select(func.pg_advisory_xact_lock(2)))
        user = session.scalar(
            select(AdminUser).where(AdminUser.username == username).with_for_update()
        )
        if user is None:
            raise ValueError("Account not found")
        removing_admin = action == "disable" or (action == "set-role" and role != "admin")
        if user.role == "admin" and user.is_active and removing_admin:
            active_admins = session.scalar(
                select(func.count())
                .select_from(AdminUser)
                .where(AdminUser.role == "admin", AdminUser.is_active.is_(True))
            )
            if active_admins <= 1:
                raise ValueError("The last active administrator cannot be disabled or demoted")
        if action == "set-password":
            validate_password(password)
            user.password_hash = password_hasher.hash(password)
        elif action == "reset-mfa":
            codes = replace_factor(session, user, secret, counter)
        elif action == "set-role" and role:
            user.role = role
        elif action == "disable":
            user.is_active = False
        elif action == "enable":
            user.is_active = True
        else:
            raise ValueError("Unsupported account operation")
        revoke_sessions(session, user.id, now())
        session.add(AdminAuditEvent(actor_id=user.id, action=action.replace("-", "_")))
    return codes


def account_exists(session: Session, username: str) -> UUID | None:
    with session.begin():
        return session.scalar(select(AdminUser.id).where(AdminUser.username == username))
