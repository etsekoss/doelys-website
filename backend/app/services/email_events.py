"""Delivery events sent by Resend, signed the Svix way, and their effect on subscribers."""

import base64
import binascii
import hashlib
import hmac
import json
import logging
import time
from datetime import datetime

from pydantic import AwareDatetime, BaseModel, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import EmailEvent, NewsletterSubscriber, OutboxEmail
from app.services.newsletter import suppress

logger = logging.getLogger(__name__)

TOLERANCE_SECONDS = 5 * 60
SUPPRESSIONS = {"email.bounced": "bounce", "email.complained": "complaint"}
KEPT = {"email.delivered", "email.failed", *SUPPRESSIONS}
RANK = {"delivered": 1, "failed": 2, "bounced": 3, "complained": 4}
HEADERS = ("svix-id", "svix-timestamp", "svix-signature")


class EventError(Exception):
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        self.code = None
        self.fields: list[tuple[str, str]] = []
        super().__init__(str(status_code))


class EventData(BaseModel):
    email_id: str = Field(default="", max_length=255)


class Event(BaseModel):
    type: str = Field(max_length=100)
    created_at: AwareDatetime
    data: EventData = EventData()


def now() -> float:
    return time.time()


def verify(secret: str, headers: dict[str, str], body: bytes) -> None:
    """Check the signature and its age; refuse anything else with 401."""
    message_id = headers.get("svix-id", "")
    timestamp = headers.get("svix-timestamp", "")
    signatures = headers.get("svix-signature", "")
    if not (message_id and timestamp and signatures) or len(message_id) > 255:
        raise EventError(401)
    try:
        key = base64.b64decode(secret.removeprefix("whsec_"), validate=True)
        sent = int(timestamp)
    except (binascii.Error, ValueError) as error:
        raise EventError(401) from error
    if len(key) < 16 or abs(now() - sent) > TOLERANCE_SECONDS:
        raise EventError(401)
    signed = f"{message_id}.{timestamp}.".encode() + body
    expected = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest())
    for candidate in signatures.split():
        version, _, signature = candidate.partition(",")
        if version == "v1" and hmac.compare_digest(signature.encode(), expected):
            return
    raise EventError(401)


def apply_event(session: Session, outbox: OutboxEmail, kind: str, occurred_at: datetime) -> None:
    """Suppressions are irreversible here; late delivery cannot revive a bounced address."""
    state = kind.removeprefix("email.")
    current = outbox.delivery_state
    # Bounce/complaint win irrespective of delivery order. Other states use provider time.
    stronger_suppression = RANK[state] >= 3 and RANK[state] > RANK.get(current, 0)
    newer = outbox.delivery_event_at is None or occurred_at > outbox.delivery_event_at
    tie = occurred_at == outbox.delivery_event_at and RANK[state] > RANK.get(current, 0)
    if stronger_suppression or (RANK.get(current, 0) < 3 and (newer or tie)):
        outbox.delivery_state, outbox.delivery_event_at = state, occurred_at
    if kind == "email.delivered":
        outbox.delivered_at = (
            min(outbox.delivered_at, occurred_at) if outbox.delivered_at else occurred_at
        )
    if kind in SUPPRESSIONS and outbox.subscriber_id is not None:
        suppress(session, outbox.subscriber_id, SUPPRESSIONS[kind])
        if kind == "email.complained":
            subscriber = session.get(NewsletterSubscriber, outbox.subscriber_id)
            if subscriber is not None and subscriber.suppression_reason == "bounce":
                subscriber.suppression_reason = "complaint"


def reconcile(session: Session, outbox: OutboxEmail) -> None:
    """An event can arrive before the send transaction commits. Keep only correlation data."""
    correlation_lock(session, outbox.provider_id)
    for event in session.scalars(
        select(EmailEvent)
        .where(
            EmailEvent.provider_id == outbox.provider_id,
            EmailEvent.outbox_id.is_(None),
        )
        .order_by(EmailEvent.occurred_at, EmailEvent.id)
        .with_for_update()
    ):
        event.outbox_id = outbox.id
        apply_event(session, outbox, event.type, event.occurred_at)


def correlation_lock(session: Session, provider_id: str) -> None:
    # Serialize the correlation check, including the interval before the sender commits its ID.
    session.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
        {"key": f"doelys-email:{provider_id}"},
    )


def receive(session: Session, secret: str | None, headers: dict[str, str], body: bytes) -> None:
    """Record a signed event once. Bounces and complaints stop every future email to the address."""
    if secret is None:
        raise EventError(503)
    verify(secret, headers, body)
    try:
        event = Event.model_validate(json.loads(body))
    except (ValueError, ValidationError) as error:
        raise EventError(400) from error
    if event.type not in KEPT:
        return
    if not event.data.email_id:
        raise EventError(400)
    with session.begin():
        correlation_lock(session, event.data.email_id)
        outbox = (
            session.scalar(
                select(OutboxEmail)
                .where(OutboxEmail.provider_id == event.data.email_id)
                .with_for_update()
            )
            if event.data.email_id
            else None
        )
        recorded = session.execute(
            pg_insert(EmailEvent)
            .values(
                id=headers["svix-id"],
                outbox_id=outbox.id if outbox else None,
                type=event.type,
                provider_id=event.data.email_id,
                occurred_at=event.created_at,
            )
            .on_conflict_do_nothing()
            .returning(EmailEvent.id)
        ).scalar()
        if recorded is None:
            logger.info("Delivery event already received")
            return
        if outbox is None:
            logger.info("Delivery event retained without a local match")
            return
        outbox_id = outbox.id
        apply_event(session, outbox, event.type, event.created_at)
    logger.info("Delivery event %s recorded for email %s", event.type, outbox_id)
