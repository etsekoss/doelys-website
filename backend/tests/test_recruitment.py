import logging
from concurrent.futures import ThreadPoolExecutor
from email import policy
from email.parser import BytesParser
from uuid import uuid4

import pytest
from alembic import command
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_applications import payload as payload
from test_applications import pdf, submit
from test_applications import private_storage as private_storage
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_careers import admin as admin
from test_careers import offer as offer
from test_careers import publish
from test_worker import FakeSender

from app.config import DEFAULT_SENDERS
from app.models import (
    APPLICATION_STATUSES,
    AdminUser,
    ApplicationNote,
    ApplicationStatusEvent,
    JobApplication,
    OutboxEmail,
)
from app.services import application_files as files
from app.services import applications
from app.services.emails import CaptureSender
from app.worker import process_next

ROOT = "/v1/admin/careers/applications"
TEAM = "team@example.com"


@pytest.fixture
def application(client, admin, offer, payload, engine):
    publish(client, admin, offer).raise_for_status()
    submit(client, payload).raise_for_status()
    with Session(engine) as session:
        return str(session.scalar(select(JobApplication.id)))


def read(client, admin, id):
    result = client.get(f"{ROOT}/{id}", headers=admin)
    result.raise_for_status()
    return result.json()


def status(client, admin, id, revision, value):
    return client.put(
        f"{ROOT}/{id}/status", headers=admin, json={"expected_revision": revision, "status": value}
    )


def erase(client, admin, id, revision=1, confirmed=True):
    return client.request(
        "DELETE",
        f"{ROOT}/{id}",
        headers=admin,
        json={"expected_revision": revision, "confirmed": confirmed},
    )


def test_status_history_notes_and_no_status_emails(client, admin, application, engine):
    detail = read(client, admin, application)
    assert detail["history"][0]["status"] == "received" and detail["notes"] == []
    for value in APPLICATION_STATUSES[1:]:
        detail = status(client, admin, application, detail["revision"], value).json()
        assert detail["status"] == value
    no_op = status(client, admin, application, detail["revision"], detail["status"]).json()
    assert no_op["revision"] == detail["revision"] and len(no_op["history"]) == 6
    note = "Internal only <script>alert('blocked')</script>"
    detail = client.post(
        f"{ROOT}/{application}/notes",
        headers=admin,
        json={"expected_revision": detail["revision"], "text": note},
    ).json()
    assert detail["notes"][0]["text"] == note and detail["notes"][0]["actor"]
    assert detail["history"][0]["previous_status"] == "selected"
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 2
        assert session.scalar(select(func.count()).select_from(ApplicationNote)) == 1


@pytest.mark.parametrize(
    "role,allowed", [("admin", True), ("recruiter", True), ("editor", False), ("marketing", False)]
)
def test_permissions_and_admin_erasure(client, admin, application, engine, role, allowed):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    for path in (ROOT, f"{ROOT}/{application}", f"{ROOT}/{application}/cv"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers=admin).status_code == (200 if allowed else 403)
    assert status(client, admin, application, 1, "reviewing").status_code == (
        200 if allowed else 403
    )
    assert client.post(
        f"{ROOT}/{application}/notes",
        headers=admin,
        json={"expected_revision": 2, "text": "Private note"},
    ).status_code == (201 if allowed else 403)
    if role != "admin":
        assert erase(client, admin, application, 3).status_code == 403
    else:
        assert erase(client, admin, application, 3).status_code == 204


def test_filters_counts_pagination_and_private_dto(client, admin, application, engine):
    with Session(engine) as session, session.begin():
        original = session.get(JobApplication, application)
        values = {
            column.name: getattr(original, column.name)
            for column in JobApplication.__table__.columns
            if column.name not in {"id", "submission_id", "cv_key"}
        }
        for index in range(24):
            session.add(
                JobApplication(
                    **{
                        **values,
                        "first_name": f"Filter{index}",
                        "status": APPLICATION_STATUSES[index % 6],
                    },
                    id=uuid4(),
                    submission_id=uuid4(),
                    cv_key=uuid4(),
                )
            )
    result = client.get(f"{ROOT}?q=Filter&status=interview", headers=admin).json()
    assert (
        result["total"] == 4
        and result["counts"]["received"] == 4
        and sum(result["counts"].values()) == 24
    )
    page = client.get(f"{ROOT}?q=Filter&page=2", headers=admin).json()
    assert len(page["items"]) == 4 and page["total"] == 24
    assert "cv_key" not in page["items"][0] and "request_digest" not in page["items"][0]
    offer = page["offers"][0]["id"]
    assert client.get(f"{ROOT}?offer_id={offer}&kind=offer", headers=admin).json()["total"] == 25
    assert client.get(f"{ROOT}?kind=spontaneous", headers=admin).json()["total"] == 0
    assert client.get(f"{ROOT}?q=%25", headers=admin).json()["total"] == 0
    assert client.get(f"{ROOT}?status=invalid", headers=admin).status_code == 422
    assert client.get(f"{ROOT}?page=0", headers=admin).status_code == 422


def test_conflicts_and_concurrent_status_changes(client, admin, application):
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(
            pool.map(
                lambda value: status(client, admin, application, 1, value),
                ["reviewing", "shortlisted"],
            )
        )
    assert sorted(result.status_code for result in results) == [200, 409]
    assert len(read(client, admin, application)["history"]) == 2
    assert (
        client.post(
            f"{ROOT}/{application}/notes",
            headers=admin,
            json={"expected_revision": 1, "text": "Stale note"},
        ).status_code
        == 409
    )


@pytest.mark.parametrize("text", ["", " ", "x" * 4001, "invalid\x00note"])
def test_invalid_notes(client, admin, application, text):
    result = client.post(
        f"{ROOT}/{application}/notes", headers=admin, json={"expected_revision": 1, "text": text}
    )
    assert result.status_code == 422 and result.json()["fields"][0]["field"] == "text"


def test_csrf_confirmation_and_erasure_resume(client, admin, application, engine, monkeypatch):
    assert erase(client, admin, application, confirmed=False).status_code == 422
    assert (
        client.put(
            f"{ROOT}/{application}/status",
            headers={"X-Admin-Session": admin["X-Admin-Session"]},
            json={"expected_revision": 1, "status": "reviewing"},
        ).status_code
        == 403
    )
    with Session(engine) as session:
        key = session.get(JobApplication, application).cv_key
    original = files.remove

    def failed(_):
        raise OSError("private filesystem error")

    monkeypatch.setattr(files, "remove", failed)
    result = erase(client, admin, application)
    assert result.status_code == 503 and result.json()["code"] == "erasure_pending"
    assert read(client, admin, application)["document_state"] == "deleting"
    assert client.get(f"{ROOT}/{application}/cv", headers=admin).status_code == 404
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 0
    monkeypatch.setattr(files, "remove", original)
    assert erase(client, admin, application).status_code == 204 and not files.path_for(key).exists()
    assert client.get(f"{ROOT}/{application}", headers=admin).status_code == 404
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(ApplicationStatusEvent)) == 0


@pytest.mark.parametrize("locale", ["fr", "en"])
def test_notifications_language_recipient_no_attachment_and_no_replay(
    client, admin, offer, payload, engine, tmp_path, locale
):
    # Publish only the validated source language; application locale determines the acknowledgement.
    if locale == "en":
        with Session(engine) as session, session.begin():
            from app.models import JobTranslation

            session.add(
                JobTranslation(
                    offer_id=offer["id"], locale="en", draft=offer["versions"][0]["draft"]
                )
            )
    publish(client, admin, offer, locale).raise_for_status()
    payload["locale"] = locale
    content = pdf()
    submit(client, payload, content).raise_for_status()
    submit(client, payload, content).raise_for_status()
    sender = CaptureSender(tmp_path / "mail")
    while process_next(engine, sender, TEAM, recruitment_email="jobs@example.com"):
        pass
    messages = [
        BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        for path in (tmp_path / "mail").glob("*.eml")
    ]
    assert len(messages) == 2
    acknowledgement = next(
        message for message in messages if str(message["To"]) == payload["email"]
    )
    assert str(acknowledgement["Subject"]) == (
        "Votre candidature" if locale == "fr" else "Your application"
    )
    assert str(acknowledgement["From"]) == DEFAULT_SENDERS["recruitment"]
    internal = next(message for message in messages if str(message["To"]) == "jobs@example.com")
    assert str(internal["From"]) == DEFAULT_SENDERS["system"]
    for message in messages:
        assert str(message["Reply-To"]) == "recrutement@doelys.com"
        assert message["X-Doelys-Simulated"] == "1"
        assert not list(message.iter_attachments())
    text, html = bodies(acknowledgement)
    # The applicant is greeted by first name, with the published offer title.
    assert text.startswith("Bonjour Ada," if locale == "fr" else "Hello Ada,")
    assert "<strong>" in html
    # The internal notification links to the authenticated file, without contact details.
    text, html = bodies(internal)
    assert "/fr/admin/applications/" in text and "/fr/admin/applications/" in html
    assert "Ada Lovelace" in text
    for message in messages:
        for body in bodies(message):
            assert payload["email"] not in body
            assert "<script" not in body
    with Session(engine) as session:
        assert set(session.scalars(select(OutboxEmail.status))) == {"sent"}


def bodies(message):
    """Plain text and HTML versions of a captured email."""
    return tuple(
        message.get_body(preferencelist=(kind,)).get_content() for kind in ("plain", "html")
    )


def test_retry_error_does_not_store_personal_data(engine, application):
    sender = FakeSender(RuntimeError("private candidate@example.com provider response"))
    assert process_next(engine, sender, TEAM)
    with Session(engine) as session:
        row = session.scalar(select(OutboxEmail).where(OutboxEmail.attempts == 1))
        assert row.status == "pending" and row.last_error == "RuntimeError"


def test_atomic_receive_rolls_back_emails_and_files(
    client, admin, offer, payload, engine, monkeypatch, private_storage
):
    publish(client, admin, offer).raise_for_status()

    def fail(*_):
        raise RuntimeError("simulated outbox failure")

    monkeypatch.setattr(applications, "enqueue", fail)
    assert submit(client, payload).status_code == 500
    assert not list(private_storage.rglob("*.pdf"))
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(JobApplication)) == 0
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 0


def test_migration_preserves_existing_application_and_does_not_notify(
    engine, application, alembic_config
):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Dedicated test database required")
    with Session(engine) as session:
        row = session.get(JobApplication, application)
        before = (
            row.first_name,
            row.last_name,
            row.email,
            row.cv_key,
            row.cv_sha256,
            row.created_at,
        )
        path = files.path_for(row.cv_key)
        content = path.read_bytes()
    command.downgrade(alembic_config, "0011")
    command.upgrade(alembic_config, "head")
    with Session(engine) as session:
        row = session.get(JobApplication, application)
        assert (
            row.first_name,
            row.last_name,
            row.email,
            row.cv_key,
            row.cv_sha256,
            row.created_at,
        ) == before
        assert path.read_bytes() == content and row.erase_after is None
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 0
        assert session.scalar(select(func.count()).select_from(ApplicationStatusEvent)) == 1
    command.check(alembic_config)


def test_search_terms_not_logged_by_access_logger(caplog):
    with caplog.at_level(logging.INFO, logger="uvicorn.access"):
        logging.getLogger("uvicorn.access").info(
            '%s - "%s %s HTTP/%s" %d', "client", "GET", ROOT + "?q=private@example.com", "1.1", 200
        )
    assert "private@example.com" not in caplog.text
