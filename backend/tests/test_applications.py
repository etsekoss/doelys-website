import io
import logging
import os
import subprocess
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from alembic import command
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, TextStringObject
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_careers import admin as admin
from test_careers import offer as offer
from test_careers import publish

from app.application_storage import erase, reconcile
from app.config import ApplicationSettings
from app.models import (
    AdminUser,
    ApplicationAttempt,
    JobApplication,
    JobOffer,
    OutboxEmail,
)
from app.schemas.applications import PRIVACY_VERSION
from app.services import application_files as files
from app.services.careers import CareerError

URL = "/v1/careers/applications"
real_scan = files.scan


def pdf(kind="plain"):
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    if kind == "encrypted":
        writer.encrypt("not-a-real-password")
    elif kind == "javascript":
        writer._root_object[NameObject("/OpenAction")] = DictionaryObject(
            {
                NameObject("/S"): NameObject("/JavaScript"),
                NameObject("/JS"): TextStringObject("app.alert('blocked')"),
            }
        )
    elif kind == "attachment":
        writer.add_attachment("test.txt", b"not allowed")
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


@pytest.fixture(autouse=True)
def private_storage(monkeypatch, tmp_path):
    config = ApplicationSettings(application_storage_dir=tmp_path)
    monkeypatch.setattr(files, "settings", lambda: config)
    monkeypatch.setattr(files, "scan", lambda _data: None)
    return tmp_path


@pytest.fixture
def payload(offer):
    return {
        "submission_id": str(uuid4()),
        "kind": "offer",
        "offer_id": offer["id"],
        "locale": "fr",
        "first_name": "Ada",
        "last_name": "Lovelace",
        "email": "candidate@example.com",
        "privacy": "true",
        "privacy_version": PRIVACY_VERSION,
    }


def submit(
    client, payload, content=None, filename="cv.pdf", content_type="application/pdf", **kwargs
):
    return client.post(
        URL,
        data=payload,
        files={"cv": (filename, pdf() if content is None else content, content_type)},
        **kwargs,
    )


def test_receive_private_cv_replay_and_no_email(
    client, admin, offer, payload, engine, private_storage, caplog
):
    publish(client, admin, offer).raise_for_status()
    content = pdf()
    with caplog.at_level(logging.INFO):
        response = submit(client, payload, content, filename="private-name.pdf")
    assert response.status_code == 201, response.text
    assert response.json() == {"status": "received"}
    assert not any(
        value in caplog.text
        for value in (payload["email"], payload["first_name"], "private-name.pdf")
    )
    assert submit(client, payload, content).status_code == 201
    assert submit(client, {**payload, "last_name": "Different"}, content).status_code == 409
    with Session(engine) as session:
        row = session.scalar(select(JobApplication))
        assert session.scalar(select(func.count()).select_from(JobApplication)) == 1
        assert (row.status, row.document_state) == ("received", "clean")
        assert row.source_offer_id == row.offer_id
        assert str(row.offer_id) == offer["id"] and row.offer_title == "Offre de test"
        assert row.privacy_version == PRIVACY_VERSION and row.privacy_acknowledged_at
        assert row.erase_after is None
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 2
        path = files.path_for(row.cv_key)
        assert path.read_bytes() == content and path.stat().st_mode & 0o777 == 0o600
        assert not list((private_storage / "quarantine").iterdir())
        application_id = row.id
    document = client.get(f"/v1/admin/careers/applications/{application_id}/cv", headers=admin)
    assert document.status_code == 200 and document.content == content
    assert (
        "attachment" in document.headers["content-disposition"]
        and "no-store" in document.headers["cache-control"]
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("first_name", ""),
        ("last_name", ""),
        ("email", "bad"),
        ("privacy", "false"),
        ("privacy_version", "old"),
        ("linkedin", "javascript:alert(1)"),
        ("portfolio", "https://user:pass@example.com"),
        ("phone", "x" * 121),
        ("cover_letter", "x" * 10001),
        ("website", "spam"),
    ],
)
def test_invalid_form_fields(client, payload, field, value, private_storage):
    response = submit(client, {**payload, field: value})
    assert response.status_code == 422, response.text
    assert any(item["field"] == field for item in response.json()["fields"])
    assert not list(private_storage.rglob("*.pdf"))


@pytest.mark.parametrize("state", ["draft", "closed", "archived", "other_language"])
def test_unavailable_offers(client, admin, offer, payload, state, private_storage):
    if state != "draft":
        offer = publish(client, admin, offer).json()
    if state in {"closed", "archived"}:
        action = "close" if state == "closed" else "archive"
        client.post(
            f"/v1/admin/careers/offers/{offer['id']}/{action}",
            headers=admin,
            json={"expected_revision": offer["revision"], "confirmed": True},
        ).raise_for_status()
    if state == "other_language":
        payload["locale"] = "en"
    assert submit(client, payload).status_code == 409
    assert not list(private_storage.rglob("*.pdf"))


def test_spontaneous_settings_and_optional_fields(client, admin, payload, engine):
    payload |= {
        "kind": "spontaneous",
        "offer_id": "",
        "desired_role": "Data engineering",
        "phone": "+33 1 00 00 00 00",
        "linkedin": "https://www.linkedin.com/in/example",
        "portfolio": "https://github.com/example",
        "cover_letter": "A short statement.",
    }
    assert submit(client, payload).status_code == 409
    config = client.put(
        "/v1/admin/careers/settings",
        headers=admin,
        json={"expected_revision": 1, "spontaneous_enabled": True},
    ).json()
    assert config["spontaneous_enabled"] and config["applications_available"]
    assert submit(client, payload).status_code == 201
    with Session(engine) as session:
        row = session.scalar(select(JobApplication))
        assert (
            row.kind == "spontaneous"
            and row.offer_id is None
            and row.desired_role == "Data engineering"
        )
    assert (
        client.put(
            "/v1/admin/careers/settings",
            headers=admin,
            json={"expected_revision": config["revision"], "spontaneous_enabled": False},
        ).status_code
        == 200
    )
    assert submit(client, {**payload, "submission_id": str(uuid4())}).status_code == 409


@pytest.mark.parametrize(
    "kind",
    [
        "encrypted",
        "javascript",
        "attachment",
        "broken",
        "oversized",
        "wrong_extension",
        "wrong_mime",
    ],
)
def test_pdf_validation(kind, private_storage):
    content = pdf(kind)
    if kind == "broken":
        content = b"%PDF-1.7\n%%EOF"
    if kind == "oversized":
        content = b"x" * (files.MAX_CV_BYTES + 1)
    with pytest.raises(CareerError) as error:
        files.prepare(
            content,
            "cv.exe" if kind == "wrong_extension" else "cv.pdf",
            "image/png" if kind == "wrong_mime" else "application/pdf",
        )
    assert error.value.status_code == (413 if kind == "oversized" else 422)
    assert not list(private_storage.rglob("*.pdf"))


def test_scanner_failure_and_database_failure_cleanup(
    client, admin, offer, payload, monkeypatch, private_storage
):
    publish(client, admin, offer).raise_for_status()

    def unavailable(_):
        raise CareerError(503, "scanner_unavailable")

    monkeypatch.setattr(files, "scan", unavailable)
    assert submit(client, payload).status_code == 503
    assert not list(private_storage.rglob("*.pdf"))
    monkeypatch.setattr(files, "scan", lambda _: None)

    original_flush = Session.flush

    def failed_flush(self, *args, **kwargs):
        if any(isinstance(row, JobApplication) for row in self.new):
            raise RuntimeError("simulated failure")
        return original_flush(self, *args, **kwargs)

    monkeypatch.setattr(Session, "flush", failed_flush)
    assert submit(client, payload).status_code == 500
    assert not list(private_storage.rglob("*.pdf"))


@pytest.mark.parametrize(
    "role,expected", [("admin", 200), ("recruiter", 200), ("editor", 403), ("marketing", 403)]
)
def test_cv_permissions(client, admin, offer, payload, engine, role, expected):
    publish(client, admin, offer).raise_for_status()
    submit(client, payload).raise_for_status()
    with Session(engine) as session, session.begin():
        application_id = session.scalar(select(JobApplication.id))
        session.scalar(select(AdminUser)).role = role
    path = f"/v1/admin/careers/applications/{application_id}/cv"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=admin).status_code == expected
    assert client.get(f"/v1/careers/applications/{application_id}/cv").status_code == 404


def test_attempt_limit_duplicates_and_body_bounds(client, payload, engine):
    for _ in range(5):
        assert submit(client, {**payload, "email": "bad"}).status_code == 422
    assert submit(client, payload).status_code == 429
    with Session(engine) as session:
        assert all("@" not in key for key in session.scalars(select(ApplicationAttempt.key)))
    assert (
        client.post(
            URL, content=b"x", headers={"Content-Length": str(files.MAX_CV_BYTES + 65537)}
        ).status_code
        == 413
    )
    assert client.post(URL, json={}).status_code == 429


def test_file_erasure_reconciliation_and_preserved_offer(
    client, admin, offer, payload, engine, private_storage
):
    publish(client, admin, offer).raise_for_status()
    submit(client, payload).raise_for_status()
    with Session(engine) as session:
        application_id = session.scalar(select(JobApplication.id))
        session.rollback()
        erase(session, application_id)
        erase(session, application_id)
        assert session.get(JobOffer, offer["id"]) is not None
        session.rollback()
        orphan = files.path_for(uuid4())
        orphan.write_bytes(b"orphan")
        old = (datetime.now(UTC) - timedelta(days=2)).timestamp()
        os.utime(orphan, (old, old))
        fresh = files.path_for(uuid4(), quarantine=True)
        fresh.write_bytes(b"in progress")
        assert reconcile(session) == 1 and fresh.exists()
        fresh.unlink()
    assert (
        client.get(f"/v1/admin/careers/applications/{application_id}/cv", headers=admin).status_code
        == 404
    )


def test_models_match_migration(engine, alembic_config):
    command.check(alembic_config)


def test_close_during_scan_refuses_and_removes_file(
    client, admin, offer, payload, engine, monkeypatch, private_storage
):
    publish(client, admin, offer).raise_for_status()

    def close_during_scan(_):
        with Session(engine) as session, session.begin():
            session.get(JobOffer, offer["id"]).closed_at = datetime.now(UTC)

    monkeypatch.setattr(files, "scan", close_during_scan)
    assert submit(client, payload).status_code == 409
    assert not list(private_storage.rglob("*.pdf"))


def test_request_shape_and_actual_body_size(client, payload, private_storage):
    assert client.post(URL, json={}).status_code == 415
    entries = [(key, (None, value)) for key, value in payload.items()]
    assert (
        client.post(
            URL,
            files=[
                *entries,
                ("cv", ("cv.pdf", pdf(), "application/pdf")),
                ("cv", ("duplicate.pdf", pdf(), "application/pdf")),
            ],
        ).status_code
        == 422
    )
    assert client.post(URL, data=payload).status_code == 415
    assert (
        client.post(
            URL, content=b"x" * (files.MAX_CV_BYTES + 65537), headers={"Content-Length": "1"}
        ).status_code
        == 413
    )
    assert not list(private_storage.rglob("*.pdf"))


def test_offer_deletion_retains_application_snapshot(client, admin, offer, payload, engine):
    offer = publish(client, admin, offer).json()
    submit(client, payload).raise_for_status()
    offer = client.post(
        f"/v1/admin/careers/offers/{offer['id']}/archive",
        headers=admin,
        json={"expected_revision": offer["revision"], "confirmed": True},
    ).json()
    client.request(
        "DELETE",
        f"/v1/admin/careers/offers/{offer['id']}",
        headers=admin,
        json={"expected_revision": offer["revision"], "confirmed": True},
    ).raise_for_status()
    with Session(engine) as session:
        row = session.scalar(select(JobApplication))
        assert (
            row.offer_id is None
            and str(row.source_offer_id) == offer["id"]
            and row.offer_title == "Offre de test"
        )
        assert files.path_for(row.cv_key).is_file()


def test_real_clamav_clean_and_eicar(private_storage, monkeypatch):
    if os.environ.get("RUN_CLAMAV_TESTS") != "1":
        pytest.skip("Requires the local ClamAV container")
    real_scan(pdf())
    eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    with pytest.raises(CareerError) as error:
        real_scan(eicar)
    assert error.value.code == "unsafe_cv"


def test_capacity_and_storage_are_fail_closed(private_storage, monkeypatch):
    files.analysis_slots.acquire()
    files.analysis_slots.acquire()
    try:
        with pytest.raises(CareerError) as error:
            files.prepare(pdf(), "cv.pdf", "application/pdf")
        assert error.value.code == "scanner_busy"
    finally:
        files.analysis_slots.release()
        files.analysis_slots.release()
    monkeypatch.setattr(files.shutil, "disk_usage", lambda _: SimpleNamespace(free=0))
    with pytest.raises(CareerError) as error:
        files.prepare(pdf(), "cv.pdf", "application/pdf")
    assert error.value.code == "storage_unavailable"
    assert not list(private_storage.rglob("*.pdf"))


def test_parser_timeout_cleans_quarantine(private_storage, monkeypatch):
    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("pdf_check", 8)

    monkeypatch.setattr(files.subprocess, "run", timeout)
    with pytest.raises(CareerError) as error:
        files.prepare(pdf(), "cv.pdf", "application/pdf")
    assert error.value.status_code == 422 and not list(private_storage.rglob("*.pdf"))


def test_unsafe_pdf_uri_is_rejected(private_storage):
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer._root_object[NameObject("/URI")] = TextStringObject("javascript:alert(1)")
    buffer = io.BytesIO()
    writer.write(buffer)
    with pytest.raises(CareerError) as error:
        files.prepare(buffer.getvalue(), "cv.pdf", "application/pdf")
    assert error.value.status_code == 422 and not list(private_storage.rglob("*.pdf"))
