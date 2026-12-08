import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from functools import cache

import pyotp
import pytest
from cryptography.fernet import Fernet
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.admin import main as admin_command
from app.config import AdminSettings
from app.models import AdminAuditEvent, AdminRecoveryCode, AdminSession, AdminUser
from app.schemas.auth import LoginRequest
from app.services import auth
from app.services.admin_accounts import create_account, maintain_account

PASSWORD = "A test-only passphrase with more than 15 characters"  # noqa: S105
TIMESTAMP = datetime(2026, 12, 6, 12, 0, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def admin_configuration(monkeypatch):
    monkeypatch.setattr(auth, "get_admin_settings", cache(lambda: AdminSettings(_env_file=None)))
    monkeypatch.setenv("ADMIN_ENCRYPTION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(auth, "now", lambda: TIMESTAMP)
    auth.get_admin_settings.cache_clear()
    yield
    auth.get_admin_settings.cache_clear()


@pytest.fixture
def account(engine):
    secret = pyotp.random_base32()
    with Session(engine) as session:
        codes = create_account(session, "test-admin", PASSWORD, secret, -1, "admin")
    return {"username": "test-admin", "secret": secret, "codes": codes}


def sign_in(client, account, **overrides):
    return client.post(
        "/v1/admin/login",
        json={
            "username": account["username"],
            "password": PASSWORD,
            "code": pyotp.TOTP(account["secret"]).at(TIMESTAMP),
            **overrides,
        },
    )


def credentials(response):
    assert response.status_code == 200, response.text
    data = response.json()
    return {"X-Admin-Session": data["session_token"], "X-CSRF-Token": data["csrf_token"]}


def test_requires_password_and_second_factor(client, account, engine):
    for fields in [
        {"username": "unknown-user"},
        {"password": "wrong"},
        {"code": "invalid-factor"},
    ]:
        response = sign_in(client, account, **fields)
        assert response.status_code == 401
        assert response.json() == {"code": "unauthorized", "fields": []}
    response = sign_in(client, account)
    headers = credentials(response)
    info = client.get("/v1/admin/session", headers=headers)
    assert info.status_code == 200
    assert info.json()["user"]["role"] == "admin"
    assert info.headers["cache-control"] == "no-store"
    with Session(engine) as session:
        user = session.scalar(select(AdminUser))
        current = session.scalar(select(AdminSession))
        assert user.password_hash.startswith("$argon2id$")
        assert user.totp_ciphertext != account["secret"]
        assert current.token_hash != response.json()["session_token"]
        assert current.csrf_hash != response.json()["csrf_token"]
        assert current.expires_at == TIMESTAMP + timedelta(hours=8)


def test_no_credentials_or_factors_leak_in_session_or_audit(client, account):
    response = sign_in(client, account)
    headers = credentials(response)
    session = client.get("/v1/admin/session", headers=headers)
    audit = client.get("/v1/admin/audit", headers=headers)
    body = session.text + audit.text
    for secret in [
        PASSWORD,
        account["secret"],
        *account["codes"],
        response.json()["session_token"],
        response.json()["csrf_token"],
    ]:
        assert secret not in body
    assert audit.status_code == 200
    assert "login_succeeded" in audit.text


@pytest.mark.parametrize("recovery", [False, True])
def test_rejects_replayed_factors_even_concurrently(client, account, engine, recovery):
    payload = LoginRequest(
        username=account["username"],
        password=PASSWORD,
        code=account["codes"][0] if recovery else pyotp.TOTP(account["secret"]).at(TIMESTAMP),
    )

    def attempt(_):
        with Session(engine) as session:
            try:
                auth.login(session, payload, "test-network")
            except auth.AuthError as error:
                return error.status_code
            return 200

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(attempt, range(2))) == [200, 401]
    assert sign_in(client, account, code=payload.code.get_secret_value()).status_code == 401


def test_accepts_next_totp_and_rotates_previous_session(client, account, monkeypatch):
    first = sign_in(client, account)
    old_headers = credentials(first)
    monkeypatch.setattr(auth, "now", lambda: TIMESTAMP + timedelta(seconds=30))
    second = client.post(
        "/v1/admin/login",
        headers=old_headers,
        json={
            "username": account["username"],
            "password": PASSWORD,
            "code": pyotp.TOTP(account["secret"]).at(TIMESTAMP + timedelta(seconds=30)),
        },
    )
    assert second.status_code == 200
    assert second.json()["session_token"] != first.json()["session_token"]
    assert client.get("/v1/admin/session", headers=old_headers).status_code == 401
    assert client.get("/v1/admin/session", headers=credentials(second)).status_code == 200


def test_recovery_is_one_use_and_revokes_other_sessions(client, account, engine):
    first = credentials(sign_in(client, account))
    recovered = sign_in(client, account, code=account["codes"][0])
    second = credentials(recovered)
    assert recovered.json()["recovery_used"] is True
    assert client.get("/v1/admin/session", headers=first).status_code == 401
    assert client.get("/v1/admin/session", headers=second).status_code == 200
    assert sign_in(client, account, code=account["codes"][0]).status_code == 401
    with Session(engine) as session:
        assert (
            session.scalar(select(func.count()).where(AdminRecoveryCode.used_at.is_not(None))) == 1
        )


def test_logout_needs_csrf_and_revokes_the_session(client, account):
    headers = credentials(sign_in(client, account))
    session_only = {"X-Admin-Session": headers["X-Admin-Session"]}
    assert client.post("/v1/admin/logout", headers=session_only).status_code == 403
    assert (
        client.post("/v1/admin/logout", headers={**headers, "X-CSRF-Token": "a" * 43}).status_code
        == 403
    )
    assert client.get("/v1/admin/session", headers=headers).status_code == 200
    assert client.post("/v1/admin/logout", headers=headers).status_code == 204
    assert client.get("/v1/admin/session", headers=headers).status_code == 401


def test_logout_all_revokes_every_session(client, account, monkeypatch):
    first = credentials(sign_in(client, account))
    timestamp = TIMESTAMP + timedelta(seconds=30)
    monkeypatch.setattr(auth, "now", lambda: timestamp)
    second = credentials(sign_in(client, account, code=pyotp.TOTP(account["secret"]).at(timestamp)))
    assert client.post("/v1/admin/logout-all", headers=second).status_code == 204
    for headers in [first, second]:
        assert client.get("/v1/admin/session", headers=headers).status_code == 401


@pytest.mark.parametrize("elapsed", [timedelta(minutes=30), timedelta(hours=8)])
def test_expires_sessions(client, account, elapsed, monkeypatch):
    headers = credentials(sign_in(client, account))
    monkeypatch.setattr(auth, "now", lambda: TIMESTAMP + elapsed)
    assert client.get("/v1/admin/session", headers=headers).status_code == 401


def test_activity_extends_idle_time_without_extending_absolute_expiry(client, account, monkeypatch):
    headers = credentials(sign_in(client, account))
    for minutes in range(20, 481, 20):
        monkeypatch.setattr(auth, "now", lambda m=minutes: TIMESTAMP + timedelta(minutes=m))
        response = client.get("/v1/admin/session", headers=headers)
        assert response.status_code == (401 if minutes == 480 else 200)
        if response.status_code == 200:
            assert datetime.fromisoformat(response.json()["expires_at"]) == TIMESTAMP + timedelta(
                hours=8
            )


@pytest.mark.parametrize(
    "role,permissions",
    [
        (
            "admin",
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
            },
        ),
        ("editor", {"publications", "media"}),
        ("marketing", {"newsletter"}),
        ("recruiter", {"careers"}),
    ],
)
def test_role_permissions_are_enforced_by_backend(client, account, engine, role, permissions):
    with Session(engine) as session, session.begin():
        user = session.scalar(select(AdminUser))
        user.role = role
    headers = credentials(sign_in(client, account))
    response = client.get("/v1/admin/session", headers=headers)
    assert set(response.json()["user"]["permissions"]) == permissions
    assert client.get("/v1/admin/audit", headers=headers).status_code == (
        200 if role == "admin" else 403
    )
    with Session(engine) as session:
        context = auth.authenticate(session, headers["X-Admin-Session"])
    for permission in {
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
    }:
        if permission in permissions:
            auth.require_permission(context, permission)
        else:
            with pytest.raises(auth.AuthError) as error:
                auth.require_permission(context, permission)
            assert error.value.status_code == 403


def test_disabling_account_invalidates_access_immediately(client, account, engine):
    headers = credentials(sign_in(client, account))
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).is_active = False
    assert client.get("/v1/admin/session", headers=headers).status_code == 401
    assert sign_in(client, account, code=account["codes"][0]).status_code == 401


@pytest.mark.parametrize("action", ["set-password", "reset-mfa", "set-role"])
def test_account_maintenance_revokes_sessions(client, account, engine, action):
    headers = credentials(sign_in(client, account))
    with Session(engine) as session:
        # A second owner is needed to demote the first one safely.
        create_account(session, "second-owner", PASSWORD, pyotp.random_base32(), -1, "admin")
        maintain_account(
            session,
            account["username"],
            action,
            password=PASSWORD + " changed",
            secret=pyotp.random_base32(),
            role="editor",
        )
    assert client.get("/v1/admin/session", headers=headers).status_code == 401


@pytest.mark.parametrize("action", ["disable", "set-role"])
def test_cannot_remove_the_last_active_administrator(client, account, engine, action):
    with Session(engine) as session, pytest.raises(ValueError, match="last active administrator"):
        maintain_account(session, account["username"], action, role="editor")


def test_limits_unknown_and_known_accounts(client, account):
    for _ in range(10):
        assert sign_in(client, account, username="unknown-user").status_code == 401
    assert sign_in(client, account, username="unknown-user").status_code == 429
    assert sign_in(client, account).status_code == 200


def test_limits_the_network_independently_of_account_name(client, account):
    for i in range(30):
        assert sign_in(client, account, username=f"unknown-{i}").status_code == 401
    assert sign_in(client, account).status_code == 429


def test_login_limit_expires_after_the_window(client, account, monkeypatch):
    for _ in range(10):
        assert sign_in(client, account, code="invalid-factor").status_code == 401
    assert sign_in(client, account).status_code == 429
    timestamp = TIMESTAMP + timedelta(minutes=16)
    monkeypatch.setattr(auth, "now", lambda: timestamp)
    assert (
        sign_in(client, account, code=pyotp.TOTP(account["secret"]).at(timestamp)).status_code
        == 200
    )


def test_requires_service_auth_even_with_valid_admin_token(client, account):
    headers = credentials(sign_in(client, account))
    assert (
        client.get(
            "/v1/admin/session", headers={**headers, "Authorization": "Bearer wrong"}
        ).status_code
        == 401
    )


def test_admin_is_closed_without_encryption_configuration(client, account, monkeypatch):
    monkeypatch.delenv("ADMIN_ENCRYPTION_KEY")
    auth.get_admin_settings.cache_clear()
    assert sign_in(client, account).status_code == 503


def test_does_not_log_credentials(client, account, caplog):
    sign_in(client, account, password=PASSWORD + " wrong")
    response = client.post(
        "/v1/admin/login",
        json={
            "username": account["username"],
            "password": PASSWORD * 20,
            "code": account["codes"][0],
        },
    )
    assert response.status_code == 422
    assert PASSWORD not in caplog.text
    assert account["secret"] not in caplog.text
    assert account["codes"][0] not in caplog.text


def test_validates_inputs_and_bounded_audit(client, account):
    assert sign_in(client, account, username="../invalid").status_code == 422
    assert sign_in(client, account, code="١٢٣٤٥٦").status_code == 401
    headers = credentials(sign_in(client, account))
    assert client.get("/v1/admin/audit?limit=101", headers=headers).status_code == 422
    assert client.get("/v1/admin/audit?limit=0", headers=headers).status_code == 422
    assert len(client.get("/v1/admin/audit?limit=1", headers=headers).json()) == 1


def test_audit_has_no_submitted_payloads(client, account, engine):
    sign_in(client, account)
    with Session(engine) as session:
        events = session.scalars(select(AdminAuditEvent)).all()
        assert {event.action for event in events} == {"account_created", "login_succeeded"}
        assert PASSWORD not in json.dumps([event.action for event in events])


def test_cli_never_prints_factors_in_a_noninteractive_terminal(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["admin", "create", "headless-test", "--role", "admin"])
    monkeypatch.setattr(sys, "stdin", io.StringIO())
    with pytest.raises(SystemExit) as error:
        admin_command()
    assert error.value.code == 2
    output = capsys.readouterr()
    assert output.out == ""
    assert "interactive terminal" in output.err
