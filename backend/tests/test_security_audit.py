"""Security regressions run only in the dedicated test database, with synthetic data."""

import base64
import logging
from uuid import uuid4

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in
from test_worker import FakeSender

from app.api import inquiries
from app.main import app
from app.models import AdminUser, OutboxEmail
from app.worker import process_next

PRIVATE_MARKER = "private-person@example.com"


def test_fernet_reads_ciphertext_created_by_version_49():
    # Public synthetic fixture generated with cryptography 49, never an administrator's key.
    key = base64.urlsafe_b64encode(bytes(range(32)))
    token = (
        b"gAAAAABndIWA7aFl4Gy7GM0xrjtjTyjGJemVVBl-_PCov_3xeSj3ps8DdIPQ8mb5GaLa0Qli4HCM"
        b"3HLXGB7MoACP-ie99K6I7FQC7L0ltsEU7y1ZTS6GnIk="
    )
    assert Fernet(key).decrypt(token) == b"SYNTHETIC-COMPATIBILITY-FIXTURE"


def test_validation_logs_never_include_untrusted_field_names(client, payload, caplog):
    with caplog.at_level(logging.WARNING):
        response = client.post("/v1/inquiries", json=payload | {PRIVATE_MARKER + "\nFORGED": "x"})
    assert response.status_code == 422
    assert PRIVATE_MARKER not in caplog.text
    assert "FORGED" not in caplog.text


@pytest.mark.parametrize(
    "path",
    [
        "/v1/admin/newsletter/subscribers?query=" + PRIVATE_MARKER,
        "/v1/editorial/publications/fr?q=" + PRIVATE_MARKER,
    ],
)
def test_access_logs_exclude_query_values(path, caplog):
    with caplog.at_level(logging.INFO, logger="uvicorn.access"):
        logging.getLogger("uvicorn.access").info(
            '%s - "%s %s HTTP/%s" %d', "client", "GET", path, "1.1", 200
        )
    assert PRIVATE_MARKER not in caplog.text
    assert path.split("?")[0] in caplog.text


def test_unexpected_error_is_generic_and_never_escapes_to_server_logs(
    client, payload, monkeypatch, caplog
):
    def fail(*_):
        raise RuntimeError(PRIVATE_MARKER)

    monkeypatch.setattr(inquiries, "submit_inquiry", fail)
    # ASGI servers log an exception that escapes the app, even with a generic 500 handler.
    with TestClient(app, raise_server_exceptions=True, headers=client.headers) as strict_client:
        response = strict_client.post("/v1/inquiries", json=payload)
    assert response.status_code == 500
    assert response.json() == {"code": "internal_server_error", "fields": []}
    assert PRIVATE_MARKER not in caplog.text


def test_worker_failure_keeps_no_provider_personal_data(client, payload, engine):
    assert client.post("/v1/inquiries", json=payload).status_code == 201
    assert process_next(engine, FakeSender(RuntimeError(PRIVATE_MARKER)), "team@example.com")
    with Session(engine) as session:
        row = session.scalar(select(OutboxEmail).where(OutboxEmail.attempts == 1))
        assert row.status == "pending"
        assert row.last_error == "RuntimeError"


@pytest.mark.parametrize("role", ["admin", "editor", "marketing", "recruiter"])
def test_roles_cannot_read_other_modules_directly(client, account, engine, role):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    headers = credentials(sign_in(client, account))
    for path, allowed in [
        ("/v1/admin/inquiries", {"admin"}),
        ("/v1/admin/audit", {"admin"}),
        ("/v1/admin/editorial/publications", {"admin", "editor"}),
        ("/v1/admin/editorial/media", {"admin", "editor"}),
        ("/v1/admin/newsletter/subscribers", {"admin", "marketing"}),
        ("/v1/admin/careers/offers", {"admin", "recruiter"}),
        ("/v1/admin/careers/applications", {"admin", "recruiter"}),
    ]:
        response = client.get(path, headers=headers)
        assert response.status_code == (200 if role in allowed else 403), path
    response = client.get(f"/v1/admin/careers/applications/{uuid4()}/cv", headers=headers)
    assert response.status_code == (404 if role in {"admin", "recruiter"} else 403)
