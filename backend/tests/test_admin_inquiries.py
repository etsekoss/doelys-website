from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in

from app.models import AdminAuditEvent, AdminUser, Inquiry, OutboxEmail

BASE = "/v1/admin/inquiries"


@pytest.fixture
def signed_in(client, account):
    return credentials(sign_in(client, account))


@pytest.fixture
def records(engine):
    with Session(engine) as session, session.begin():
        for index, (status, kind) in enumerate(
            [("new", "contact"), ("in_progress", "quote"), ("closed", "contact")], start=1
        ):
            session.add(
                Inquiry(
                    id=UUID(int=index),
                    status=status,
                    kind=kind,
                    locale="fr" if index != 2 else "en",
                    name=f"Test person {index}",
                    email=f"person{index}@example.com",
                    message="Private message <script>alert('test')</script>",
                    client_hash="private-network-fingerprint",
                    created_at=datetime(2026, 12, 6, tzinfo=UTC),
                    emails=[OutboxEmail(kind="notification"), OutboxEmail(kind="acknowledgement")],
                )
            )
    return [str(UUID(int=index)) for index in (3, 2, 1)]


def test_empty_list_and_stable_pagination(client, signed_in, records):
    first = client.get(BASE, headers=signed_in, params={"page_size": 2})
    assert first.status_code == 200
    assert first.headers["cache-control"] == "no-store"
    assert first.json()["total"] == 3
    assert first.json()["page"] == 1
    assert [row["id"] for row in first.json()["items"]] == records[:2]
    second = client.get(BASE, headers=signed_in, params={"page_size": 2, "page": 2})
    assert [row["id"] for row in second.json()["items"]] == records[2:]
    beyond = client.get(BASE, headers=signed_in, params={"page": 100})
    assert beyond.json()["items"] == []
    assert beyond.json()["total"] == 3
    assert "message" not in first.json()["items"][0]
    assert "client_hash" not in first.text
    assert "private-network-fingerprint" not in first.text
    assert "emails" not in first.json()["items"][0]


def test_empty_database(client, signed_in):
    assert client.get(BASE, headers=signed_in).json() == {
        "items": [],
        "total": 0,
        "page": 1,
        "page_size": 20,
    }


@pytest.mark.parametrize(
    "filters,expected",
    [
        ({"status": "new"}, [str(UUID(int=1))]),
        ({"kind": "quote"}, [str(UUID(int=2))]),
        ({"status": "closed", "kind": "contact"}, [str(UUID(int=3))]),
        ({"status": "closed", "kind": "quote"}, []),
    ],
)
def test_filters(client, signed_in, records, filters, expected):
    result = client.get(BASE, headers=signed_in, params=filters)
    assert result.status_code == 200
    assert [row["id"] for row in result.json()["items"]] == expected
    assert result.json()["total"] == len(expected)


@pytest.mark.parametrize(
    "filters",
    [
        {"page": 0},
        {"page": 1_000_001},
        {"page": "x"},
        {"page_size": 0},
        {"page_size": 51},
        {"status": "unknown"},
        {"kind": "unknown"},
    ],
)
def test_rejects_invalid_filters(client, signed_in, filters):
    response = client.get(BASE, headers=signed_in, params=filters)
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_detail_is_private_and_explicit(client, signed_in, records):
    response = client.get(f"{BASE}/{records[0]}", headers=signed_in)
    assert response.status_code == 200
    assert set(response.json()) == {
        "id",
        "kind",
        "status",
        "locale",
        "name",
        "email",
        "created_at",
        "message",
    }
    assert response.json()["message"].startswith("Private message")
    assert response.headers["cache-control"] == "no-store"
    assert client.get(f"{BASE}/{uuid4()}", headers=signed_in).status_code == 404
    assert client.get(f"{BASE}/invalid", headers=signed_in).status_code == 422


@pytest.mark.parametrize("role", ["editor", "marketing", "recruiter"])
def test_other_roles_cannot_read_or_change_inquiries(client, signed_in, records, engine, role):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    for path in (BASE, f"{BASE}/{records[0]}", f"{BASE}/{uuid4()}"):
        assert client.get(path, headers=signed_in).status_code == 403
    assert (
        client.patch(
            f"{BASE}/{records[0]}/status",
            headers=signed_in,
            json={"status": "new", "expected_status": "closed"},
        ).status_code
        == 403
    )


def test_requires_both_authentication_layers_and_csrf(client, signed_in, records):
    path = f"{BASE}/{records[0]}/status"
    body = {"status": "new", "expected_status": "closed"}
    assert client.get(BASE).status_code == 401
    assert (
        client.get(BASE, headers={**signed_in, "Authorization": "Bearer invalid"}).status_code
        == 401
    )
    for csrf in ("", "forged"):
        response = client.patch(path, headers={**signed_in, "X-CSRF-Token": csrf}, json=body)
        assert response.status_code == 403
    assert (
        client.patch(
            path, headers={**signed_in, "X-Admin-Session": "invalid"}, json=body
        ).status_code
        == 401
    )


def test_updates_are_persistent_idempotent_audited_and_do_not_send_email(
    client, signed_in, records, engine, caplog
):
    path = f"{BASE}/{records[2]}/status"
    body = {"status": "in_progress", "expected_status": "new"}
    assert client.patch(path, headers=signed_in, json=body).json()["status"] == "in_progress"
    assert client.patch(path, headers=signed_in, json=body).status_code == 200
    assert client.get(f"{BASE}/{records[2]}", headers=signed_in).json()["status"] == "in_progress"
    with Session(engine) as session:
        events = list(
            session.scalars(
                select(AdminAuditEvent).where(AdminAuditEvent.action == "inquiry_status_changed")
            )
        )
        assert len(events) == 1
        assert str(events[0].target_id) == records[2]
        assert events[0].actor_id == session.scalar(select(AdminUser.id))
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 6
        assert set(session.scalars(select(OutboxEmail.status))) == {"pending"}
        assert set(session.scalars(select(OutboxEmail.attempts))) == {0}
    for private in ("person1@example.com", "Private message", "private-network-fingerprint"):
        assert private not in caplog.text
    conflict = client.patch(
        path, headers=signed_in, json={"status": "closed", "expected_status": "new"}
    )
    assert conflict.status_code == 409
    assert client.get(f"{BASE}/{records[2]}", headers=signed_in).json()["status"] == "in_progress"
    assert (
        client.patch(
            path, headers=signed_in, json={"status": "closed", "expected_status": "in_progress"}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            path, headers=signed_in, json={"status": "new", "expected_status": "closed"}
        ).status_code
        == 200
    )


def test_concurrent_updates_do_not_overwrite_each_other(client, signed_in, records):
    def update(status):
        return client.patch(
            f"{BASE}/{records[2]}/status",
            headers=signed_in,
            json={"status": status, "expected_status": "new"},
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(update, ["in_progress", "closed"])) == [200, 409]


@pytest.mark.parametrize(
    "body",
    [
        {"status": "invalid", "expected_status": "new"},
        {"status": "closed"},
        {"status": "closed", "expected_status": "new", "message": "not allowed"},
    ],
)
def test_mutation_validation(client, signed_in, records, body):
    assert (
        client.patch(f"{BASE}/{records[2]}/status", headers=signed_in, json=body).status_code == 422
    )


def test_status_is_rolled_back_if_audit_cannot_be_recorded(
    client, signed_in, records, engine, monkeypatch
):
    original = Session.add

    def fail_audit(session, instance, **kwargs):
        if isinstance(instance, AdminAuditEvent) and instance.action == "inquiry_status_changed":
            raise RuntimeError("Simulated audit failure")
        return original(session, instance, **kwargs)

    monkeypatch.setattr(Session, "add", fail_audit)
    response = client.patch(
        f"{BASE}/{records[2]}/status",
        headers=signed_in,
        json={"status": "closed", "expected_status": "new"},
    )
    assert response.status_code == 500
    with Session(engine) as session:
        assert session.get(Inquiry, UUID(records[2])).status == "new"
        assert (
            session.scalar(
                select(func.count())
                .select_from(AdminAuditEvent)
                .where(AdminAuditEvent.action == "inquiry_status_changed")
            )
            == 0
        )


def test_missing_record_is_not_created(client, signed_in):
    assert (
        client.patch(
            f"{BASE}/{uuid4()}/status",
            headers=signed_in,
            json={"status": "closed", "expected_status": "new"},
        ).status_code
        == 404
    )
