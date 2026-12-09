"""Durable local allocation: no quota inspection call or full-access provider key."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import EmailSettings
from app.models import EmailTransportState


def state(session: Session) -> EmailTransportState:
    session.execute(
        insert(EmailTransportState)
        .values(
            id="resend",
            next_request_at=datetime(1970, 1, 1, tzinfo=UTC),
        )
        .on_conflict_do_nothing()
    )
    return session.scalar(
        select(EmailTransportState).where(EmailTransportState.id == "resend").with_for_update()
    )


def reserve(session: Session, settings: EmailSettings, now: datetime) -> float:
    """Reserve every HTTP attempt, including retries, conservatively. Return a waiting time."""
    current = state(session)
    day, month = now.strftime("%Y-%m-%d"), now.strftime("%Y-%m")
    if current.usage_day != day:
        current.usage_day, current.daily_requests = day, 0
    if current.usage_month != month:
        current.usage_month, current.monthly_requests = month, 0
    reset = now
    if current.daily_requests >= settings.resend_daily_budget:
        reset = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    if current.monthly_requests >= settings.resend_monthly_budget:
        reset = (now.replace(day=28) + timedelta(days=4)).replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )
    delay = (max(current.next_request_at, reset) - now).total_seconds()
    if delay > 0:
        return delay
    current.daily_requests += 1
    current.monthly_requests += 1
    current.next_request_at = now + timedelta(milliseconds=settings.resend_send_interval_ms)
    return 0.0


def defer(session: Session, now: datetime, seconds: float) -> None:
    current = state(session)
    current.next_request_at = max(current.next_request_at, now + timedelta(seconds=seconds))
