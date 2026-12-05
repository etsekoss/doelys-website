"""Sends the emails waiting in the outbox.

python -m app.worker                  run until stopped
python -m app.worker --retry-failed   put abandoned emails back in the queue, then exit
"""

import logging
import signal
import sys
import threading
from datetime import timedelta

from sqlalchemy import Engine, func, select, update
from sqlalchemy.orm import Session

from app.config import EmailSettings
from app.db import get_engine
from app.models import OutboxEmail
from app.services.emails import EmailSender, build_email, create_sender

logger = logging.getLogger(__name__)

POLL_SECONDS = 5
# Retries span about 18 hours. They must stay under 24 hours, the period during which Resend
# recognizes an idempotency key and refuses to send the same email twice.
MAX_ATTEMPTS = 16
MAX_DELAY = timedelta(hours=2)


def retry_delay(attempts: int) -> timedelta:
    return min(timedelta(minutes=2 ** (attempts - 1)), MAX_DELAY)


def process_next(engine: Engine, sender: EmailSender, notification_email: str) -> bool:
    """Send the next due email. Return False when there is nothing to send.

    The row stays locked while sending: other workers skip it, and a crash releases it.
    """
    with Session(engine) as session, session.begin():
        outbox = session.scalar(
            select(OutboxEmail)
            .where(OutboxEmail.status == "pending", OutboxEmail.next_attempt_at <= func.now())
            .order_by(OutboxEmail.next_attempt_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if outbox is None:
            return False

        email = build_email(outbox, notification_email)
        outbox.attempts += 1
        try:
            outbox.provider_id = sender.send(email, idempotency_key=str(outbox.id))
        except Exception as error:  # One failing email must not block the others.
            outbox.last_error = f"{type(error).__name__}: {error}"
            if outbox.attempts >= MAX_ATTEMPTS:
                outbox.status = "failed"
            else:
                outbox.next_attempt_at = func.now() + retry_delay(outbox.attempts)
            logger.warning("Email %s: attempt %d failed", outbox.id, outbox.attempts)
        else:
            outbox.status = "sent"
            outbox.sent_at = func.now()
            outbox.last_error = None
            logger.info("Email %s sent", outbox.id)
    return True


def retry_failed(engine: Engine) -> int:
    with Session(engine) as session, session.begin():
        return session.execute(
            update(OutboxEmail)
            .where(OutboxEmail.status == "failed")
            .values(status="pending", attempts=0, next_attempt_at=func.now())
        ).rowcount


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    engine = get_engine()
    if "--retry-failed" in sys.argv[1:]:
        logger.info("%d email(s) put back in the queue", retry_failed(engine))
        return

    settings = EmailSettings()
    sender = create_sender(settings)
    stop = threading.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())

    logger.info("Worker started with the %s email backend", settings.email_backend)
    while not stop.is_set():
        if not process_next(engine, sender, settings.notification_email):
            stop.wait(POLL_SECONDS)


if __name__ == "__main__":
    main()
