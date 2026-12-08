import base64
import hashlib
import hmac
import json
import time
from itertools import permutations

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_newsletter import add_subscriber, campaign_email

from app.api import newsletter as newsletter_api
from app.config import NewsletterSettings
from app.models import EmailEvent, NewsletterSubscriber, OutboxEmail

KEY = b"0123456789abcdef0123456789abcdef"
SECRET = "whsec_" + base64.b64encode(KEY).decode()
URL = "/v1/newsletter/events"


@pytest.fixture(autouse=True)
def webhook_secret(monkeypatch):
    settings = NewsletterSettings(_env_file=None, resend_webhook_secret=SECRET)
    monkeypatch.setattr(newsletter_api, "get_newsletter_settings", lambda: settings)


def signed(body, message_id="msg_1", timestamp=None, key=KEY):
    timestamp = str(int(time.time()) if timestamp is None else timestamp)
    signature = base64.b64encode(
        hmac.new(key, f"{message_id}.{timestamp}.".encode() + body, hashlib.sha256).digest()
    ).decode()
    return {
        "svix-id": message_id,
        "svix-timestamp": timestamp,
        "svix-signature": f"v1,bad v1,{signature}",
        "content-type": "application/json",
    }


def event(kind, email_id="provider-1"):
    return json.dumps(
        {"type": kind, "created_at": "2026-12-07T10:00:00Z", "data": {"email_id": email_id}}
    ).encode()


@pytest.fixture
def delivered_email(engine):
    """A campaign email sent to an active subscriber, plus another one still waiting."""
    subscriber = add_subscriber(engine)
    campaign_email(engine, subscriber, "a" * 43)
    campaign_email(engine, subscriber, "b" * 43, status="pending")
    with Session(engine) as session, session.begin():
        row = session.scalar(select(OutboxEmail).where(OutboxEmail.status == "sent"))
        row.provider_id = "provider-1"
    return subscriber


def subscriber_state(engine, subscriber_id):
    with Session(engine) as session:
        subscriber = session.get(NewsletterSubscriber, subscriber_id)
        return subscriber.status, subscriber.suppression_reason


@pytest.mark.parametrize(
    "kind,reason", [("email.bounced", "bounce"), ("email.complained", "complaint")]
)
def test_bounces_and_complaints_suppress_the_address(client, engine, delivered_email, kind, reason):
    body = event(kind)
    assert client.post(URL, content=body, headers=signed(body)).status_code == 204
    assert subscriber_state(engine, delivered_email) == ("suppressed", reason)
    with Session(engine) as session:
        waiting = session.scalar(select(OutboxEmail).where(OutboxEmail.provider_id.is_(None)))
        assert (waiting.status, waiting.secret) == ("skipped", None)
        assert session.scalar(select(EmailEvent.type)) == kind


def test_delivery_is_recorded_once(client, engine, delivered_email):
    body = event("email.delivered")
    for _ in range(2):
        assert client.post(URL, content=body, headers=signed(body)).status_code == 204
    with Session(engine) as session:
        assert len(session.scalars(select(EmailEvent)).all()) == 1
        sent = session.scalar(select(OutboxEmail).where(OutboxEmail.provider_id == "provider-1"))
        assert sent.delivered_at is not None
    assert subscriber_state(engine, delivered_email) == ("active", None)


def test_a_replayed_bounce_changes_nothing_more(client, engine, delivered_email):
    body = event("email.bounced")
    client.post(URL, content=body, headers=signed(body))
    with Session(engine) as session, session.begin():
        session.get(NewsletterSubscriber, delivered_email).status = "active"
    assert client.post(URL, content=body, headers=signed(body)).status_code == 204
    assert subscriber_state(engine, delivered_email)[0] == "active"


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"svix-id": "msg_1", "svix-timestamp": str(int(time.time()))},
        signed(b"other body"),
        signed(event("email.bounced"), key=b"another key of thirty-two bytes!"),
        signed(event("email.bounced"), timestamp=int(time.time()) - 301),
        signed(event("email.bounced"), timestamp=int(time.time()) + 3600),
        signed(event("email.bounced"), timestamp="soon"),
    ],
)
def test_unsigned_altered_or_old_events_are_refused(client, engine, delivered_email, headers):
    response = client.post(URL, content=event("email.bounced"), headers=headers)
    assert response.status_code == 401
    assert subscriber_state(engine, delivered_email) == ("active", None)
    with Session(engine) as session:
        assert session.scalars(select(EmailEvent)).all() == []


def test_other_and_unknown_events_are_ignored(client, engine, delivered_email):
    for index, body in enumerate((event("email.opened"), event("email.bounced", "unknown"))):
        response = client.post(URL, content=body, headers=signed(body, f"msg_{index}"))
        assert response.status_code == 204
    assert subscriber_state(engine, delivered_email) == ("active", None)
    with Session(engine) as session:
        [recorded] = session.scalars(select(EmailEvent)).all()
        assert recorded.outbox_id is None


def test_events_are_refused_without_a_configured_secret(client, monkeypatch):
    monkeypatch.setattr(
        newsletter_api, "get_newsletter_settings", lambda: NewsletterSettings(_env_file=None)
    )
    body = event("email.bounced")
    assert client.post(URL, content=body, headers=signed(body)).status_code == 503


def test_malformed_signed_events_are_refused(client):
    body = b"not json"
    assert client.post(URL, content=body, headers=signed(body)).status_code == 400


@pytest.mark.parametrize(
    "sequence", list(permutations(("email.delivered", "email.bounced", "email.complained")))
)
def test_out_of_order_events_never_revive_a_suppressed_address(
    client, engine, delivered_email, sequence
):
    for kind in sequence:
        body = event(kind)
        assert (
            client.post(URL, content=body, headers=signed(body, "msg_" + kind)).status_code == 204
        )
    assert subscriber_state(engine, delivered_email) == ("suppressed", "complaint")
    with Session(engine) as session:
        sent = session.scalar(select(OutboxEmail).where(OutboxEmail.provider_id == "provider-1"))
        assert sent.delivery_state == "complained"
        assert sent.delivered_at is not None
        assert len(session.scalars(select(EmailEvent)).all()) == 3


@pytest.mark.parametrize("reverse", [False, True])
def test_delivery_and_failure_use_provider_time_not_arrival_time(
    client, engine, delivered_email, reverse
):
    values = [
        {
            "type": "email.delivered",
            "created_at": "2026-12-07T10:00:00Z",
            "data": {"email_id": "provider-1"},
        },
        {
            "type": "email.failed",
            "created_at": "2026-12-07T11:00:00Z",
            "data": {"email_id": "provider-1"},
        },
    ]
    for value in reversed(values) if reverse else values:
        body = json.dumps(value).encode()
        assert (
            client.post(URL, content=body, headers=signed(body, "msg_" + value["type"])).status_code
            == 204
        )
    with Session(engine) as session:
        sent = session.scalar(select(OutboxEmail).where(OutboxEmail.provider_id == "provider-1"))
        assert sent.delivery_state == "failed" and sent.status == "sent"
    assert subscriber_state(engine, delivered_email) == ("active", None)
