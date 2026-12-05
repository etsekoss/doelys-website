from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Inquiry, OutboxEmail
from app.schemas.inquiries import InquiryCreate

# Covers a double click, a page reload or a retry after a lost response.
# A later submission is deliberate, so it always creates a new inquiry.
REPLAY_WINDOW = timedelta(minutes=10)


def submit_inquiry(session: Session, data: InquiryCreate) -> tuple[Inquiry, bool]:
    """Store an inquiry and its emails together. Return it and whether it is new.

    Submitting is idempotent: replaying an identical request returns the first inquiry.
    This is not a protection against abuse, since changing one character is enough to avoid it.
    """
    with session.begin():
        # Serialize submissions from one address so that simultaneous replays are detected.
        session.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(data.email, 0))))
        existing = session.scalar(
            select(Inquiry)
            .filter_by(**data.model_dump())
            .where(Inquiry.created_at > func.now() - REPLAY_WINDOW)
            .limit(1)
        )
        if existing:
            session.expunge(existing)
            return existing, False

        inquiry = Inquiry(
            **data.model_dump(),
            emails=[OutboxEmail(kind="notification"), OutboxEmail(kind="acknowledgement")],
        )
        session.add(inquiry)
    return inquiry, True
