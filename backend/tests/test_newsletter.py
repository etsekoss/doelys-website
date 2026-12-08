from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in

from app.models import (
    AdminAuditEvent,
    AdminUser,
    NewsletterAttempt,
    NewsletterCampaign,
    NewsletterExclusion,
    NewsletterSubscriber,
    OutboxEmail,
)
from app.services import newsletter
from app.services.newsletter import token_hash

PUBLIC = "/v1/newsletter"
ADMIN = "/v1/admin/newsletter"


def form(**overrides):
    return {
        "email": "Ada.Lovelace@Example.com",
        "locale": "fr",
        "consent": True,
        "consent_version": "2026-12-07",
        **overrides,
    }


def subscribers(engine):
    with Session(engine) as session:
        return session.scalars(select(NewsletterSubscriber)).all()


def outbox(engine):
    with Session(engine) as session:
        return session.scalars(select(OutboxEmail).order_by(OutboxEmail.next_attempt_at)).all()


def add_subscriber(engine, email="grace@example.com", status="active", locale="fr", **values):
    with Session(engine) as session, session.begin():
        subscriber = NewsletterSubscriber(
            email=email,
            locale=locale,
            status=status,
            consent_version="2026-12-07",
            consent_at=func.now(),
            confirmed_at=func.now() if status != "pending" else None,
            client_hash="0" * 64,
            **values,
        )
        session.add(subscriber)
        session.flush()
        return subscriber.id


def campaign_email(engine, subscriber_id, token, status="sent"):
    """A campaign email already written for this subscriber, with its unsubscribe token."""
    with Session(engine) as session, session.begin():
        campaign = NewsletterCampaign(status="sending")
        session.add(campaign)
        session.flush()
        session.add(
            OutboxEmail(
                kind="campaign",
                campaign_id=campaign.id,
                subscriber_id=subscriber_id,
                locale="fr",
                priority=1,
                status=status,
                secret=token if status == "pending" else None,
                unsubscribe_token_hash=token_hash(token),
            )
        )


def set_role(engine, role):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role


@pytest.fixture
def signed_in(client, account):
    return credentials(sign_in(client, account))


@pytest.mark.parametrize(
    "changes",
    [
        {"consent": False},
        {"consent": None},
        {"consent_version": "2020-01-01"},
        {"website": "https://spam.example"},
        {"email": "not-an-address"},
        {"locale": "de"},
        {"unexpected": "field"},
    ],
)
def test_subscription_requires_consent_and_valid_fields(client, engine, changes):
    data = {key: value for key, value in form(**changes).items() if value is not None}
    response = client.post(f"{PUBLIC}/subscriptions", json=data)
    assert response.status_code == 422
    assert subscribers(engine) == []
    assert outbox(engine) == []


def test_subscription_queues_one_confirmation_without_storing_the_token(client, engine):
    response = client.post(f"{PUBLIC}/subscriptions", json=form())
    assert response.status_code == 202
    assert response.content == b""

    [subscriber] = subscribers(engine)
    assert subscriber.email == "ada.lovelace@example.com"
    assert subscriber.status == "pending"
    assert subscriber.consent_version == "2026-12-07"
    assert subscriber.confirmed_at is None
    assert len(subscriber.client_hash) == 64
    [email] = outbox(engine)
    assert (email.kind, email.locale, email.priority) == ("newsletter_confirmation", "fr", 0)
    assert len(email.secret) == 43
    assert subscriber.confirmation_token_hash == token_hash(email.secret)
    assert email.secret not in subscriber.confirmation_token_hash


def test_requests_for_the_same_address_are_throttled(client, engine):
    for _ in range(2):
        assert client.post(f"{PUBLIC}/subscriptions", json=form()).status_code == 202
    assert len(outbox(engine)) == 1

    with Session(engine) as session, session.begin():
        session.execute(
            update(NewsletterSubscriber).values(
                confirmation_sent_at=func.now() - timedelta(minutes=11)
            )
        )
    assert client.post(f"{PUBLIC}/subscriptions", json=form(locale="en")).status_code == 202

    first, second = outbox(engine)
    assert (first.status, first.secret) == ("skipped", None)
    assert (second.status, second.locale) == ("pending", "en")
    [subscriber] = subscribers(engine)
    assert subscriber.locale == "en"
    assert subscriber.confirmation_token_hash == token_hash(second.secret)


@pytest.mark.parametrize("status", ["active", "suppressed"])
def test_active_and_suppressed_addresses_receive_nothing(client, engine, status):
    add_subscriber(engine, "ada.lovelace@example.com", status)
    response = client.post(f"{PUBLIC}/subscriptions", json=form())
    assert response.status_code == 202
    assert outbox(engine) == []
    [subscriber] = subscribers(engine)
    assert subscriber.status == status


def test_requests_are_limited_per_network(client, engine):
    for index in range(5):
        response = client.post(f"{PUBLIC}/subscriptions", json=form(email=f"p{index}@example.com"))
        assert response.status_code == 202
    response = client.post(f"{PUBLIC}/subscriptions", json=form(email="p5@example.com"))
    assert response.status_code == 429
    assert response.json() == {"code": "too_many_requests", "fields": []}
    response = client.post(
        f"{PUBLIC}/subscriptions",
        json=form(email="p5@example.com"),
        headers={"X-Client-IP": "198.51.100.7"},
    )
    assert response.status_code == 202
    assert len(subscribers(engine)) == 6


def test_confirmation_token_works_once(client, engine):
    client.post(f"{PUBLIC}/subscriptions", json=form())
    [email] = outbox(engine)
    token = email.secret

    assert client.post(f"{PUBLIC}/confirm", json={"token": token}).json() == {"status": "confirmed"}
    [subscriber] = subscribers(engine)
    assert subscriber.status == "active"
    assert subscriber.confirmed_at is not None
    assert subscriber.confirmation_token_hash is None
    assert client.post(f"{PUBLIC}/confirm", json={"token": token}).json() == {"status": "invalid"}


def test_expired_unknown_and_malformed_tokens_are_refused(client, engine):
    client.post(f"{PUBLIC}/subscriptions", json=form())
    [email] = outbox(engine)
    with Session(engine) as session, session.begin():
        session.execute(
            update(NewsletterSubscriber).values(
                confirmation_expires_at=func.now() - timedelta(seconds=1)
            )
        )
    for token in (email.secret, "A" * 43):
        assert client.post(f"{PUBLIC}/confirm", json={"token": token}).json() == {
            "status": "invalid"
        }
        assert client.post(f"{PUBLIC}/unsubscribe", json={"token": token}).json() == {
            "status": "invalid"
        }
    assert client.post(f"{PUBLIC}/confirm", json={"token": "short"}).status_code == 422
    assert subscribers(engine)[0].status == "pending"


def test_worker_failure_never_activates_a_subscription_or_sends_an_expired_link(client, engine):
    from test_worker import FakeSender

    from app.worker import process_next

    client.post(f"{PUBLIC}/subscriptions", json=form()).raise_for_status()
    assert process_next(
        engine, FakeSender(TimeoutError("Provider unavailable")), "team@example.com"
    )
    [subscriber] = subscribers(engine)
    assert subscriber.status == "pending" and subscriber.confirmed_at is None
    [email] = outbox(engine)
    assert email.status == "pending" and email.attempts == 1
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(next_attempt_at=func.now()))
        session.execute(
            update(NewsletterSubscriber).values(
                confirmation_expires_at=func.now() - timedelta(seconds=1)
            )
        )
    recovered = FakeSender()
    assert process_next(engine, recovered, "team@example.com")
    assert recovered.sent == []
    [email] = outbox(engine)
    assert (email.status, email.secret) == ("skipped", None)


def test_unsubscribing_is_idempotent_and_stops_waiting_emails(client, engine):
    subscriber_id = add_subscriber(engine)
    token, other = "u" * 43, "w" * 43
    campaign_email(engine, subscriber_id, token)
    campaign_email(engine, subscriber_id, other, status="pending")

    for _ in range(2):
        response = client.post(f"{PUBLIC}/unsubscribe", json={"token": token})
        assert response.json() == {"status": "unsubscribed"}
    [subscriber] = subscribers(engine)
    assert subscriber.status == "unsubscribed"
    assert subscriber.unsubscribed_at is not None
    waiting = next(email for email in outbox(engine) if email.status != "sent")
    assert (waiting.status, waiting.secret) == ("skipped", None)


def test_a_former_subscriber_must_confirm_again(client, engine):
    add_subscriber(engine, "ada.lovelace@example.com", "unsubscribed")
    assert client.post(f"{PUBLIC}/subscriptions", json=form()).status_code == 202
    [subscriber] = subscribers(engine)
    assert subscriber.status == "pending"
    [email] = outbox(engine)
    assert email.kind == "newsletter_confirmation"
    assert client.post(f"{PUBLIC}/confirm", json={"token": email.secret}).json() == {
        "status": "confirmed"
    }


def test_housekeeping_forgets_old_requests(client, engine, monkeypatch):
    monkeypatch.setenv("RETENTION_PURGE_ENABLED", "true")
    old = func.now() - timedelta(days=31)
    never = add_subscriber(engine, "never@example.com", "pending")
    former = add_subscriber(engine, "former@example.com", "pending")
    recent = add_subscriber(engine, "recent@example.com", "pending")
    with Session(engine) as session, session.begin():
        session.execute(
            update(NewsletterSubscriber)
            .where(NewsletterSubscriber.id.in_([never, former]))
            .values(consent_at=old)
        )
        session.execute(
            update(NewsletterSubscriber)
            .where(NewsletterSubscriber.id == former)
            .values(confirmed_at=old)
        )
        session.add(NewsletterAttempt(client_hash="old", created_at=old))
        session.add(NewsletterAttempt(client_hash="new"))

    with Session(engine) as session:
        newsletter.housekeeping(session)

    remaining = {subscriber.id: subscriber.status for subscriber in subscribers(engine)}
    assert remaining == {recent: "pending"}
    with Session(engine) as session:
        assert session.scalars(select(NewsletterAttempt.client_hash)).all() == ["new"]
        assert session.get(NewsletterExclusion, "former@example.com").reason == "unsubscribed"


def test_marketing_lists_searches_and_unsubscribes(client, engine, account):
    set_role(engine, "marketing")
    headers = credentials(sign_in(client, account))
    active = add_subscriber(engine, "grace@example.com")
    add_subscriber(engine, "alan@example.com", "pending", "en")
    add_subscriber(engine, "50%off@example.com", "unsubscribed")

    page = client.get(f"{ADMIN}/subscribers", headers=headers).json()
    assert page["total"] == 3
    assert page["counts"] == {
        "pending": 1,
        "active": 1,
        "unsubscribed": 1,
        "suppressed": 0,
        "active_fr": 1,
        "active_en": 0,
    }
    found = client.get(f"{ADMIN}/subscribers", params={"query": "%"}, headers=headers).json()
    assert [item["email"] for item in found["items"]] == ["50%off@example.com"]
    filtered = client.get(
        f"{ADMIN}/subscribers", params={"status": "pending", "locale": "en"}, headers=headers
    ).json()
    assert [item["email"] for item in filtered["items"]] == ["alan@example.com"]

    response = client.post(f"{ADMIN}/subscribers/{active}/unsubscribe", headers=headers)
    assert response.status_code == 200
    assert response.json()["status"] == "unsubscribed"
    response = client.post(f"{ADMIN}/subscribers/{uuid4()}/unsubscribe", headers=headers)
    assert response.status_code == 404
    with Session(engine) as session:
        actions = session.scalars(select(AdminAuditEvent.action)).all()
    assert "newsletter_subscriber_unsubscribed" in actions


def test_only_administrators_erase_subscribers(client, engine, account):
    subscriber_id = add_subscriber(engine, "grace@example.com")
    set_role(engine, "marketing")
    headers = credentials(sign_in(client, account))
    assert client.delete(f"{ADMIN}/subscribers/{subscriber_id}", headers=headers).status_code == 403

    set_role(engine, "admin")
    # Permissions follow the role at once, without signing in again.
    assert client.delete(f"{ADMIN}/subscribers/{subscriber_id}", headers=headers).status_code == 204
    assert subscribers(engine) == []
    with Session(engine) as session:
        event = session.scalar(
            select(AdminAuditEvent).where(AdminAuditEvent.action == "newsletter_subscriber_erased")
        )
    assert event.target_id == subscriber_id


@pytest.mark.parametrize("role", ["editor", "recruiter"])
def test_other_roles_cannot_see_subscribers(client, engine, account, role):
    set_role(engine, role)
    headers = credentials(sign_in(client, account))
    assert client.get(f"{ADMIN}/subscribers", headers=headers).status_code == 403
    assert client.get(f"{ADMIN}/campaigns", headers=headers).status_code == 403


def test_administration_requires_a_session(client):
    assert client.get(f"{ADMIN}/subscribers").status_code == 401
    response = client.get(f"{ADMIN}/subscribers")
    assert response.headers["cache-control"] == "no-store"
