"""Dashboard figures computed in the database from the existing module tables.

Each section requires the permission of its module. Days follow the Europe/Paris calendar and
the period ends today. No figure is estimated: when a date is not recorded, nothing is derived.
"""

from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Date, cast, distinct, func, select
from sqlalchemy.orm import Session

from app.models import (
    Inquiry,
    JobApplication,
    JobOffer,
    JobTranslation,
    NewsletterCampaign,
    NewsletterSubscriber,
    Publication,
    PublicationTranslation,
)
from app.schemas.dashboard import (
    Dashboard,
    DashboardActivity,
    DashboardMetrics,
    DashboardPending,
    DashboardSeries,
    FlowMetric,
    StockMetric,
)
from app.services.auth import AuthContext
from app.services.editorial import status_filter

PERIODS = (7, 30, 90)
ACTIVITY_LIMIT = 5
ZONE = "Europe/Paris"


class DashboardError(Exception):
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        super().__init__("Dashboard request refused")


def now() -> datetime:
    return datetime.now(UTC)


def local_day(column):
    return cast(func.timezone(ZONE, column), Date)


def daily(session: Session, column, since: datetime, *conditions) -> dict[date, int]:
    day = local_day(column).label("day")
    rows = session.execute(
        select(day, func.count()).where(column >= since, *conditions).group_by(day)
    )
    return dict(rows.all())


def first_publications():
    """First public date of each live publication; an unpublished translation has no date."""
    return (
        select(func.min(PublicationTranslation.published_at).label("at"))
        .join(Publication, Publication.id == PublicationTranslation.publication_id)
        .where(Publication.archived_at.is_(None), PublicationTranslation.published.is_not(None))
        .group_by(PublicationTranslation.publication_id)
        .subquery()
    )


def recent(session: Session, query, build: Callable[..., DashboardActivity]):
    return [build(*row) for row in session.execute(query.limit(ACTIVITY_LIMIT))]


def read_dashboard(session: Session, current: AuthContext, days: int) -> Dashboard:
    if days not in PERIODS:
        raise DashboardError(422)
    allowed = set(current.info.user.permissions)
    today = now().astimezone(ZoneInfo(ZONE)).date()
    dates = [today - timedelta(days=days - 1 - index) for index in range(days)]
    previous_dates = [day - timedelta(days=days) for day in dates]
    since = datetime.combine(previous_dates[0], time(), tzinfo=ZoneInfo(ZONE))

    metrics, pending = DashboardMetrics(), DashboardPending()
    series: list[DashboardSeries] = []
    activity: list[DashboardActivity] = []

    def add_series(key, counts: dict[date, int]) -> tuple[int, int]:
        series.append(DashboardSeries(key=key, values=[counts.get(day, 0) for day in dates]))
        return (
            sum(counts.get(day, 0) for day in dates),
            sum(counts.get(day, 0) for day in previous_dates),
        )

    with session.begin():
        if "inquiries" in allowed:
            received, before = add_series("inquiries", daily(session, Inquiry.created_at, since))
            metrics.inquiries = FlowMetric(current=received, previous=before)
            pending.inquiries = session.scalar(select(func.count()).where(Inquiry.status == "new"))
            activity += recent(
                session,
                select(Inquiry.id, Inquiry.name, Inquiry.kind, Inquiry.created_at).order_by(
                    Inquiry.created_at.desc(), Inquiry.id.desc()
                ),
                lambda id, name, kind, at: DashboardActivity(
                    kind="inquiry", id=id, label=name, context=kind, at=at
                ),
            )

        if "publications" in allowed:
            first = first_publications()
            added, _ = add_series("publications", daily(session, first.c.at, since))
            metrics.publications = StockMetric(
                total=session.scalar(select(func.count()).select_from(first)), added=added
            )
            pending.drafts = session.scalar(
                select(func.count(distinct(PublicationTranslation.publication_id)))
                .join(Publication, Publication.id == PublicationTranslation.publication_id)
                .where(*status_filter("draft"))
            )
            activity += recent(
                session,
                select(
                    PublicationTranslation.publication_id,
                    PublicationTranslation.published["title"].astext,
                    PublicationTranslation.locale,
                    PublicationTranslation.published_at,
                )
                .join(Publication, Publication.id == PublicationTranslation.publication_id)
                .where(
                    Publication.archived_at.is_(None),
                    PublicationTranslation.published.is_not(None),
                    PublicationTranslation.published_at.is_not(None),
                )
                .order_by(PublicationTranslation.published_at.desc()),
                lambda id, title, locale, at: DashboardActivity(
                    kind="publication", id=id, label=title or "", context=locale, at=at
                ),
            )

        if "newsletter" in allowed:
            confirmed = NewsletterSubscriber.confirmed_at
            added, _ = add_series("subscribers", daily(session, confirmed, since))
            metrics.subscribers = StockMetric(
                total=session.scalar(
                    select(func.count()).where(NewsletterSubscriber.status == "active")
                ),
                added=added,
            )
            activity += recent(
                session,
                select(
                    NewsletterSubscriber.id,
                    NewsletterSubscriber.email,
                    NewsletterSubscriber.locale,
                    confirmed,
                )
                .where(confirmed.is_not(None))
                .order_by(confirmed.desc()),
                lambda id, email, locale, at: DashboardActivity(
                    kind="subscriber", id=id, label=email, context=locale, at=at
                ),
            )
            activity += recent(
                session,
                select(
                    NewsletterCampaign.id, NewsletterCampaign.name, NewsletterCampaign.completed_at
                )
                .where(
                    NewsletterCampaign.status == "sent",
                    NewsletterCampaign.completed_at.is_not(None),
                )
                .order_by(NewsletterCampaign.completed_at.desc()),
                lambda id, name, at: DashboardActivity(kind="campaign", id=id, label=name, at=at),
            )

        if "careers" in allowed:
            clean = JobApplication.document_state == "clean"
            received, before = add_series(
                "applications", daily(session, JobApplication.created_at, since, clean)
            )
            metrics.applications = FlowMetric(current=received, previous=before)
            pending.applications = session.scalar(
                select(func.count()).where(clean, JobApplication.status == "received")
            )
            # The publication date of an offer changes when it is republished: no "added" figure.
            metrics.offers = StockMetric(
                total=session.scalar(
                    select(func.count(distinct(JobOffer.id)))
                    .join(JobTranslation, JobTranslation.offer_id == JobOffer.id)
                    .where(
                        JobOffer.archived_at.is_(None),
                        JobOffer.closed_at.is_(None),
                        JobTranslation.published.is_not(None),
                    )
                )
            )
            activity += recent(
                session,
                select(
                    JobApplication.id,
                    JobApplication.first_name,
                    JobApplication.last_name,
                    JobApplication.offer_title,
                    JobApplication.created_at,
                )
                .where(clean)
                .order_by(JobApplication.created_at.desc(), JobApplication.id.desc()),
                lambda id, first, last, offer, at: DashboardActivity(
                    kind="application",
                    id=id,
                    label=f"{first} {last}".strip(),
                    context=offer or None,
                    at=at,
                ),
            )
            activity += recent(
                session,
                select(
                    JobTranslation.offer_id,
                    JobTranslation.published["title"].astext,
                    JobTranslation.locale,
                    JobTranslation.published_at,
                )
                .join(JobOffer, JobOffer.id == JobTranslation.offer_id)
                .where(
                    JobOffer.archived_at.is_(None),
                    JobTranslation.published.is_not(None),
                    JobTranslation.published_at.is_not(None),
                )
                .order_by(JobTranslation.published_at.desc()),
                lambda id, title, locale, at: DashboardActivity(
                    kind="offer", id=id, label=title or "", context=locale, at=at
                ),
            )

    activity.sort(key=lambda event: (event.at, str(event.id)), reverse=True)
    return Dashboard(
        days=days,
        dates=dates,
        metrics=metrics,
        series=series,
        pending=pending,
        activity=activity[:ACTIVITY_LIMIT],
    )
