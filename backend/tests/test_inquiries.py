from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import create_engine, func, select, update
from sqlalchemy.orm import Session

from app.db import get_session
from app.main import app
from app.models import Inquiry, OutboxEmail
from app.services import inquiries


def count(engine, model):
    with Session(engine) as session:
        return session.scalar(select(func.count()).select_from(model))


def test_stores_the_inquiry_with_its_emails(client, engine, payload):
    response = client.post("/v1/inquiries", json=payload)

    assert response.status_code == 201
    with Session(engine) as session:
        inquiry = session.scalars(select(Inquiry)).one()
        assert str(inquiry.id) == response.json()["id"]
        assert (inquiry.kind, inquiry.status, inquiry.email) == ("contact", "new", payload["email"])
        assert {(e.kind, e.status) for e in inquiry.emails} == {
            ("notification", "pending"),
            ("acknowledgement", "pending"),
        }


def test_stores_nothing_when_an_email_cannot_be_queued(client, engine, payload, monkeypatch):
    # Two emails of the same kind violate a unique constraint.
    monkeypatch.setattr(inquiries, "OutboxEmail", lambda kind: OutboxEmail(kind="notification"))

    response = client.post("/v1/inquiries", json=payload)

    assert response.status_code == 500
    assert response.json() == {"code": "internal_server_error", "fields": []}
    assert count(engine, Inquiry) == 0


def test_replay_returns_the_first_inquiry(client, engine, payload):
    first = client.post("/v1/inquiries", json=payload)
    second = client.post("/v1/inquiries", json=payload)

    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json() == second.json()
    assert count(engine, OutboxEmail) == 2


def test_simultaneous_replays_create_one_inquiry(client, engine, payload):
    with ThreadPoolExecutor(8) as pool:
        responses = list(pool.map(lambda _: client.post("/v1/inquiries", json=payload), range(8)))

    assert Counter(r.status_code for r in responses) == {201: 1, 200: 7}
    assert count(engine, Inquiry) == 1


@pytest.mark.parametrize(
    "change",
    [
        {"name": "Grace Hopper"},
        {"message": "Nous avons aussi un second projet."},
        {"kind": "quote"},
        {"locale": "en"},
    ],
)
def test_any_difference_creates_a_new_inquiry(client, payload, change):
    client.post("/v1/inquiries", json=payload)

    assert client.post("/v1/inquiries", json=payload | change).status_code == 201


def test_identical_inquiry_is_accepted_again_after_the_window(client, engine, payload):
    client.post("/v1/inquiries", json=payload)
    with Session(engine) as session, session.begin():
        session.execute(update(Inquiry).values(created_at=func.now() - timedelta(minutes=11)))

    assert client.post("/v1/inquiries", json=payload).status_code == 201


@pytest.mark.parametrize(
    ("change", "field", "code"),
    [
        ({"name": " A "}, "name", "string_too_short"),
        ({"name": "Ada\nBcc: x"}, "name", "string_pattern_mismatch"),
        ({"email": "ada@"}, "email", "value_error"),
        ({"message": "court     "}, "message", "string_too_short"),
        ({"message": "x" * 3001}, "message", "string_too_long"),
        ({"message": "caractère nul \x00"}, "message", "string_pattern_mismatch"),
        ({"locale": "de"}, "locale", "literal_error"),
        ({"status": "closed"}, "status", "extra_forbidden"),
    ],
)
def test_rejects_invalid_data(client, engine, payload, change, field, code):
    response = client.post("/v1/inquiries", json=payload | change)

    assert response.status_code == 422
    assert response.json() == {
        "code": "validation_error",
        "fields": [{"field": field, "code": code}],
    }
    assert count(engine, Inquiry) == 0


def test_errors_share_one_format(client):
    malformed = client.post("/v1/inquiries", content="{")
    assert (malformed.status_code, malformed.json()["code"]) == (422, "validation_error")

    unknown = client.get("/unknown")
    assert (unknown.status_code, unknown.json()) == (404, {"code": "not_found", "fields": []})


def test_reports_an_unavailable_database(client, payload):
    def unreachable_session():
        with Session(create_engine("postgresql+psycopg://nobody@127.0.0.1:1/none")) as session:
            yield session

    assert client.get("/health").json() == {"status": "ok"}
    app.dependency_overrides[get_session] = unreachable_session
    try:
        responses = [client.get("/health"), client.post("/v1/inquiries", json=payload)]
    finally:
        app.dependency_overrides.clear()

    for response in responses:
        assert response.status_code == 503
        assert response.json() == {"code": "service_unavailable", "fields": []}
