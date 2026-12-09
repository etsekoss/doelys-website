"""Sends the emails waiting in the outbox and starts the scheduled campaigns.

python -m app.worker                  run until stopped
python -m app.worker --retry-failed   put abandoned emails back in the queue, then exit
"""

import atexit
import logging
import signal
import sys
import threading
import time
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import Engine, exists, func, or_, select, update
from sqlalchemy.orm import Session

from app.config import EmailSettings, RetentionSettings
from app.db import get_engine
from app.models import NewsletterCampaign, OutboxEmail
from app.services import campaigns, email_budget, email_events
from app.services.application_emails import compose as compose_application
from app.services.emails import (
    Email,
    EmailSender,
    PermanentEmailError,
    RateLimitedError,
    ResendSender,
    Routing,
    build_email,
    create_sender,
)
from app.services.newsletter_emails import compose
from app.services.retention import run as run_retention

logger = logging.getLogger(__name__)

POLL_SECONDS = 5
HOUSEKEEPING_SECONDS = 3600
# Retries span about 18 hours. They must stay under 24 hours, the period during which Resend
# recognizes an idempotency key and refuses to send the same email twice.
MAX_ATTEMPTS = 16
MAX_DELAY = timedelta(hours=2)
# One hour of margin before the provider forgets its 24-hour idempotency keys.
DISPATCH_WINDOW = timedelta(hours=23)
NO_RETRY = ("PermanentEmailError", "IdempotencyWindowExpired", "LegacyDispatchNeedsReview")


@dataclass(frozen=True)
class Processed:
    """One row handled; `pause` is the time to wait before the next one."""

    pause: float = 0.0


def retry_delay(attempts: int) -> timedelta:
    return min(timedelta(minutes=2 ** (attempts - 1)), MAX_DELAY)


def process_next(
    engine: Engine,
    sender: EmailSender,
    notification_email: str,
    campaign_pause: float = 0.0,
    recruitment_email: str | None = None,
    routing: Routing | None = None,
) -> Processed | None:
    """Send the next due email. Return None when there is nothing to send.

    `routing` gives senders and reply mailboxes; by default, those of the configuration defaults.

    Contact and confirmation emails go before campaign emails; a paused campaign waits.
    The row stays locked while sending: other workers skip it, and a crash releases it.
    """
    sending = exists().where(
        NewsletterCampaign.id == OutboxEmail.campaign_id, NewsletterCampaign.status == "sending"
    )
    with Session(engine) as session, session.begin():
        outbox = session.scalar(
            select(OutboxEmail)
            .where(
                OutboxEmail.status == "pending",
                OutboxEmail.next_attempt_at <= func.now(),
                or_(OutboxEmail.kind != "campaign", sending),
            )
            .order_by(OutboxEmail.priority, OutboxEmail.next_attempt_at)
            .limit(1)
            .with_for_update(skip_locked=True, of=OutboxEmail)
        )
        if outbox is None:
            return None

        routing = routing or Routing.defaults(notification_email, recruitment_email)
        if outbox.application_id is not None:
            email = compose_application(session, outbox, routing)
        elif outbox.inquiry_id is not None:
            email = build_email(outbox, routing, campaigns.site_url())
        else:
            email = compose(session, outbox, routing)
        if email is None:
            outbox.status = "skipped"
            outbox.completed_at = func.now()
            outbox.secret = None
            outbox.dispatch_payload = None
            logger.info("Email %s skipped: recipient no longer concerned", outbox.id)
            return Processed()

        moment = datetime.now(UTC)
        if outbox.dispatch_started_at and moment >= outbox.dispatch_started_at + DISPATCH_WINDOW:
            outbox.status, outbox.last_error = "failed", "IdempotencyWindowExpired"
            outbox.completed_at = moment
            outbox.secret = outbox.dispatch_payload = None
            return Processed()
        # Older failed real sends have no reliable first-attempt timestamp: require reconciliation.
        if (
            isinstance(sender, ResendSender)
            and outbox.attempts
            and outbox.dispatch_started_at is None
        ):
            outbox.status, outbox.last_error = "failed", "LegacyDispatchNeedsReview"
            outbox.completed_at = moment
            return Processed()
        if (
            isinstance(sender, ResendSender)
            and sender.policy
            and (pause := email_budget.reserve(session, sender.policy, moment))
        ):
            outbox.next_attempt_at = moment + timedelta(seconds=pause)
            return Processed(pause=pause)
        if outbox.dispatch_payload is None:
            outbox.dispatch_payload = asdict(email)
            outbox.dispatch_started_at = moment
        outbox_id = outbox.id
        lease_until = moment + timedelta(seconds=30)
        outbox.next_attempt_at = lease_until
        # This checkpoint must survive a process crash after provider acceptance.
        # Release the row, then lock it again: another worker may finish it in between.

    with Session(engine) as session, session.begin():
        outbox = session.scalar(
            select(OutboxEmail)
            .where(
                OutboxEmail.id == outbox_id,
                OutboxEmail.status == "pending",
                OutboxEmail.next_attempt_at == lease_until,
                or_(OutboxEmail.kind != "campaign", sending),
            )
            .with_for_update(skip_locked=True)
        )
        if outbox is None:
            return Processed()
        if datetime.now(UTC) >= outbox.dispatch_started_at + DISPATCH_WINDOW:
            outbox.status, outbox.last_error = "failed", "IdempotencyWindowExpired"
            outbox.completed_at = func.now()
            outbox.secret = outbox.dispatch_payload = None
            return Processed()
        # A concurrent unsubscribe/cancellation clears the snapshot and changes the status.
        email = Email(**outbox.dispatch_payload)
        try:
            outbox.provider_id = sender.send(email, idempotency_key=str(outbox.id))
        except RateLimitedError as error:
            # Nothing was sent: wait as asked, without counting a failed attempt.
            outbox.next_attempt_at = func.now() + timedelta(seconds=error.retry_after)
            outbox.last_error = "RateLimitedError"
            if isinstance(sender, ResendSender):
                email_budget.defer(session, datetime.now(UTC), error.retry_after)
            logger.warning(
                "Email %s: provider rate limit, retry in %ss", outbox.id, error.retry_after
            )
            return Processed(pause=error.retry_after)
        except PermanentEmailError:
            outbox.attempts += 1
            outbox.status, outbox.last_error = "failed", "PermanentEmailError"
            outbox.completed_at = func.now()
            outbox.secret = outbox.dispatch_payload = None
            logger.warning("Email %s: permanent provider rejection", outbox.id)
        except Exception as error:  # One failing email must not block the others.
            outbox.attempts += 1
            outbox.last_error = type(error).__name__
            if outbox.attempts >= MAX_ATTEMPTS:
                outbox.status = "failed"
                outbox.completed_at = func.now()
            else:
                outbox.next_attempt_at = func.now() + retry_delay(outbox.attempts)
            logger.warning("Email %s: attempt %d failed", outbox.id, outbox.attempts)
        else:
            outbox.attempts += 1
            outbox.status = "sent"
            outbox.sent_at = func.now()
            outbox.completed_at = func.now()
            outbox.last_error = None
            # The token now lives only in the email; its hash keeps unsubscription working.
            outbox.secret = None
            outbox.dispatch_payload = None
            email_events.reconcile(session, outbox)
            logger.info("Email %s sent", outbox.id)
        if isinstance(sender, ResendSender) and sender.pause:
            email_budget.defer(session, datetime.now(UTC), sender.pause)
        return Processed(pause=campaign_pause if outbox.kind == "campaign" else 0.0)


def schedule_campaigns(engine: Engine) -> None:
    """Start the campaigns that are due and close the finished ones."""
    with Session(engine) as session:
        while campaigns.launch_due(session):
            pass
        campaigns.complete_finished(session)


def housekeeping(engine: Engine, sender: EmailSender) -> None:
    settings = RetentionSettings()
    if settings.retention_purge_enabled:
        try:
            report = run_retention(engine, apply=True, settings=settings)
            logger.info("Retention completed: %d category(s)", len(report["categories"]))
        except Exception as error:
            # A failed purge must neither block email delivery nor log personal data.
            logger.error("Retention incomplete: %s", type(error).__name__)


def retry_failed(engine: Engine) -> int:
    with Session(engine) as session, session.begin():
        return session.execute(
            update(OutboxEmail)
            .where(
                OutboxEmail.status == "failed",
                or_(OutboxEmail.last_error.is_(None), OutboxEmail.last_error.not_in(NO_RETRY)),
                # Never erase the only evidence of a legacy attempt before reconciliation.
                OutboxEmail.dispatch_started_at > datetime.now(UTC) - DISPATCH_WINDOW,
                OutboxEmail.delivery_state.is_(None),
            )
            .values(status="pending", attempts=0, next_attempt_at=func.now(), completed_at=None)
        ).rowcount


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    engine = get_engine()
    if "--retry-failed" in sys.argv[1:]:
        logger.info("%d email(s) put back in the queue", retry_failed(engine))
        return

    settings = EmailSettings()
    campaigns.site_url()  # Links need the public address: fail now rather than when sending.
    sender = create_sender(settings)
    if isinstance(sender, ResendSender):
        atexit.register(sender.close)
    routing = Routing.from_settings(settings)
    campaign_pause = settings.campaign_send_interval_ms / 1000
    stop = threading.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())

    logger.info("Worker started with the %s email backend", settings.email_backend)
    scheduled_at = cleaned_at = 0.0
    while not stop.is_set():
        if settings.worker_heartbeat_path is not None:
            settings.worker_heartbeat_path.touch()
        moment = time.monotonic()
        if moment - cleaned_at >= HOUSEKEEPING_SECONDS:
            housekeeping(engine, sender)
            cleaned_at = moment
        if moment - scheduled_at >= POLL_SECONDS:
            schedule_campaigns(engine)
            scheduled_at = moment
        processed = process_next(
            engine,
            sender,
            settings.notification_email,
            campaign_pause,
            settings.recruitment_notification_email,
            routing,
        )
        if processed is None:
            stop.wait(POLL_SECONDS)
        elif processed.pause:
            # Quota pauses can last until next month; still run scheduling and housekeeping.
            stop.wait(min(processed.pause, 60.0))


if __name__ == "__main__":
    main()
