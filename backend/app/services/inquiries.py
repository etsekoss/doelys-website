import logging
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Inquiry, OutboxEmail
from app.schemas.inquiries import InquiryCreate

logger = logging.getLogger(__name__)

# Covers a double click, a page reload or a retry after a lost response.
# A later submission is deliberate, so it always creates a new inquiry.
REPLAY_WINDOW = timedelta(minutes=10)


class TooManyInquiriesError(Exception):
    pass


def submit_inquiry(
    session: Session, data: InquiryCreate, client_hash: str, max_per_hour: int
) -> tuple[Inquiry, bool]:
    """Store an inquiry and its emails together. Return it and whether it is new.

    Submitting is idempotent: replaying an identical request returns the first inquiry.
    The hourly limit applies to each visitor and to each email address, because every inquiry
    sends an acknowledgement to an address that may belong to someone else.
    """
    with session.begin():
        # One submission at a time, so that simultaneous ones are counted correctly.
        session.execute(select(func.pg_advisory_xact_lock(1)))
        existing = session.scalar(
            select(Inquiry)
            .filter_by(**data.model_dump())
            .where(Inquiry.created_at > func.now() - REPLAY_WINDOW)
            .limit(1)
        )
        if existing:
            session.expunge(existing)
            logger.info("Inquiry %s replayed", existing.id)
            return existing, False

        recent = session.scalar(
            select(func.count()).where(
                or_(
                    Inquiry.client_hash == client_hash,
                    func.lower(Inquiry.email) == data.email.lower(),
                ),
                Inquiry.created_at > func.now() - timedelta(hours=1),
            )
        )
        if recent >= max_per_hour:
            logger.warning("Inquiry refused: hourly limit reached by %s", client_hash[:12])
            raise TooManyInquiriesError

        inquiry = Inquiry(
            **data.model_dump(),
            client_hash=client_hash,
            emails=[OutboxEmail(kind="notification"), OutboxEmail(kind="acknowledgement")],
        )
        session.add(inquiry)
    logger.info("Inquiry %s received", inquiry.id)
    return inquiry, True
