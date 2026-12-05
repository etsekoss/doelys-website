from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Inquiry, OutboxEmail
from app.schemas.inquiries import InquiryCreate

DUPLICATE_WINDOW = timedelta(hours=24)


def submit_inquiry(session: Session, data: InquiryCreate) -> tuple[Inquiry, bool]:
    """Store an inquiry and its emails together. Return it and whether it is new.

    Resubmitting the same content within the window returns the first inquiry, which covers
    double clicks, page reloads and retries after a lost response.
    """
    with session.begin():
        # Serialize submissions from one address so that simultaneous duplicates are detected.
        session.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(data.email, 0))))
        existing = session.scalar(
            select(Inquiry)
            .where(
                Inquiry.email == data.email,
                Inquiry.kind == data.kind,
                Inquiry.message == data.message,
                Inquiry.created_at > func.now() - DUPLICATE_WINDOW,
            )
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
