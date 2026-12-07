"""Delivery events sent by Resend, signed the Svix way, and their effect on subscribers."""

import base64
import binascii
import hashlib
import hmac
import json
import logging
import time

from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import EmailEvent, OutboxEmail
from app.services.newsletter import suppress

logger = logging.getLogger(__name__)

TOLERANCE_SECONDS = 5 * 60
SUPPRESSIONS = {"email.bounced": "bounce", "email.complained": "complaint"}
KEPT = {"email.delivered", *SUPPRESSIONS}
HEADERS = ("svix-id", "svix-timestamp", "svix-signature")


class EventError(Exception):
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        self.code = None
        self.fields: list[tuple[str, str]] = []
        super().__init__(str(status_code))


class EventData(BaseModel):
    email_id: str = ""


class Event(BaseModel):
    type: str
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
    if abs(now() - sent) > TOLERANCE_SECONDS:
        raise EventError(401)
    signed = f"{message_id}.{timestamp}.".encode() + body
    expected = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest())
    for candidate in signatures.split():
        version, _, signature = candidate.partition(",")
        if version == "v1" and hmac.compare_digest(signature.encode(), expected):
            return
    raise EventError(401)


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
    with session.begin():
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
            )
            .on_conflict_do_nothing()
            .returning(EmailEvent.id)
        ).scalar()
        if recorded is None:
            logger.info("Delivery event already received")
            return
        if outbox is None:
            logger.info("Delivery event for an unknown email ignored")
            return
        outbox_id = outbox.id
        if event.type == "email.delivered":
            outbox.delivered_at = outbox.delivered_at or func.now()
        elif outbox.subscriber_id is not None:
            suppress(session, outbox.subscriber_id, SUPPRESSIONS[event.type])
    logger.info("Delivery event %s recorded for email %s", event.type, outbox_id)
