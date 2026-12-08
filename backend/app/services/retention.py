"""Idempotent local retention. Reports contain counts/optional opaque IDs, never personal fields."""

import calendar
from datetime import UTC, datetime, timedelta

from sqlalchemy import Text, delete, exists, func, or_, select
from sqlalchemy.orm import Session

from app.application_storage import erase
from app.config import AdminSettings, RetentionSettings
from app.models import (
    AdminAuditEvent,
    AdminSession,
    EmailEvent,
    Inquiry,
    JobApplication,
    NewsletterAttempt,
    NewsletterSubscriber,
    OutboxEmail,
)
from app.services import retention_holds as holds


def months_before(now, months):
    return months_after(now, -months)


def months_after(now, months):
    year, month = divmod(now.year * 12 + now.month - 1 + months, 12)
    return now.replace(
        year=year, month=month + 1, day=min(now.day, calendar.monthrange(year, month + 1)[1])
    )


def child_held(column, target):
    return exists().where(column == target, holds.held("email", OutboxEmail.id.cast(Text)))


def parent_held(scope, column):
    # A category-wide hold protects only emails actually belonging to that category.
    return column.is_not(None) & holds.held(scope, column.cast(Text))


def report(ids, protected, apply, include_ids=False):
    result = {"eligible": len(ids), "held": len(protected), "deleted": len(ids) if apply else 0}
    if include_ids:
        result["ids"] = [str(id) for id in ids]
    return result


def clean_newsletter(session, settings, *, apply=False, now=None, include_ids=False):
    from app.services.newsletter import SUBSCRIPTION_LOCK, remember_exclusion

    now = now or datetime.now(UTC)
    cutoff = now - timedelta(days=settings.retention_pending_days)
    with session.begin():
        holds.lock(session)
        session.execute(select(func.pg_advisory_xact_lock(SUBSCRIPTION_LOCK)))
        condition = or_(
            NewsletterSubscriber.status.in_(("unsubscribed", "suppressed")),
            (NewsletterSubscriber.status == "pending") & (NewsletterSubscriber.consent_at < cutoff),
        )
        # Match the sender's outbox -> subscriber lock order.
        if apply:
            session.execute(
                select(OutboxEmail.id)
                .where(
                    OutboxEmail.subscriber_id.in_(select(NewsletterSubscriber.id).where(condition))
                )
                .order_by(OutboxEmail.id)
                .with_for_update()
            ).all()
        rows = session.scalars(
            select(NewsletterSubscriber).where(condition).with_for_update()
        ).all()
        ids, protected = [], []
        for row in rows:
            blocked = holds.is_held(session, "subscriber", row.id) or session.scalar(
                select(child_held(OutboxEmail.subscriber_id, row.id))
            )
            if blocked:
                protected.append(row.id)
                continue
            ids.append(row.id)
            if apply:
                if row.status in ("unsubscribed", "suppressed") or row.confirmed_at is not None:
                    remember_exclusion(session, row, row.suppression_reason or "unsubscribed")
                session.execute(delete(OutboxEmail).where(OutboxEmail.subscriber_id == row.id))
                session.delete(row)
        result = report(ids, protected, apply, include_ids)
        counters = NewsletterAttempt.created_at < now - timedelta(hours=24)
        result["expired_counters"] = session.scalar(
            select(func.count()).select_from(NewsletterAttempt).where(counters)
        )
        if apply:
            session.execute(delete(NewsletterAttempt).where(counters))
        return result


def run(engine, *, apply=False, now=None, settings=None, include_ids=False):
    settings = settings or RetentionSettings()
    if apply and not settings.retention_purge_enabled:
        raise ValueError("Retention purge is disabled; use simulation or explicitly enable it.")
    now = now or datetime.now(UTC)
    if now.tzinfo is None:
        raise ValueError("Retention requires an aware UTC timestamp")
    result = {"simulation": not apply, "as_of": now.isoformat(), "categories": {}}
    categories = result["categories"]
    email_cutoff = now - timedelta(days=settings.retention_email_days)
    # The worker does not need (and must not load) the administrator encryption-key file.
    idle = timedelta(minutes=AdminSettings(_env_file=None).admin_idle_minutes)
    session_end = func.least(
        AdminSession.expires_at,
        AdminSession.last_seen_at + idle,
        func.coalesce(AdminSession.revoked_at, AdminSession.expires_at),
    )
    with Session(engine) as session:
        for name, scope, model, condition, parent_guard in (
            (
                "contacts",
                "contact",
                Inquiry,
                (Inquiry.status == "closed")
                & (
                    Inquiry.closed_at + func.make_interval(0, settings.retention_contact_months)
                    < now
                ),
                child_held(OutboxEmail.inquiry_id, Inquiry.id),
            ),
            (
                "sessions",
                "session",
                AdminSession,
                session_end < now - timedelta(days=settings.retention_session_days),
                False,
            ),
            (
                "audit",
                "audit",
                AdminAuditEvent,
                AdminAuditEvent.created_at + func.make_interval(0, settings.retention_audit_months)
                < now,
                False,
            ),
            (
                "transactional_emails",
                "email",
                OutboxEmail,
                OutboxEmail.kind.in_(
                    (
                        "notification",
                        "acknowledgement",
                        "newsletter_confirmation",
                        "campaign_test",
                        "application_acknowledgement",
                        "application_notification",
                    )
                )
                & OutboxEmail.status.in_(("sent", "failed", "skipped", "cancelled"))
                & (OutboxEmail.completed_at < email_cutoff),
                or_(
                    parent_held("contact", OutboxEmail.inquiry_id),
                    parent_held("application", OutboxEmail.application_id),
                    parent_held("subscriber", OutboxEmail.subscriber_id),
                ),
            ),
        ):
            with session.begin():
                holds.lock(session)
                if apply and model is Inquiry:
                    session.execute(
                        select(OutboxEmail.id)
                        .where(OutboxEmail.inquiry_id.in_(select(Inquiry.id).where(condition)))
                        .order_by(OutboxEmail.id)
                        .with_for_update()
                    ).all()
                candidates = list(
                    session.scalars(select(model.id).where(condition).with_for_update())
                )
                protected = list(
                    session.scalars(
                        select(model.id).where(
                            model.id.in_(candidates),
                            or_(holds.held(scope, model.id.cast(Text)), parent_guard),
                        )
                    )
                )
                ids = [id for id in candidates if id not in protected]
                categories[name] = report(ids, protected, apply, include_ids)
                if apply:
                    session.execute(delete(model).where(model.id.in_(ids)))
        categories["newsletter"] = clean_newsletter(
            session, settings, apply=apply, now=now, include_ids=include_ids
        )
        with session.begin():
            holds.lock(session)
            condition = (JobApplication.status == "rejected") & (
                JobApplication.closed_at
                + func.make_interval(0, settings.retention_application_months)
                < now
            )
            ids = list(session.scalars(select(JobApplication.id).where(condition)))
            protected = list(
                session.scalars(
                    select(JobApplication.id).where(
                        condition,
                        or_(
                            holds.held("application", JobApplication.id.cast(Text)),
                            child_held(OutboxEmail.application_id, JobApplication.id),
                        ),
                    )
                )
            )
            eligible = [id for id in ids if id not in protected]
            categories["applications"] = report(eligible, protected, False, include_ids)
            categories["applications"]["basis_pending"] = not bool(
                settings.retention_rejected_basis_reference.strip()
            )
            categories["undated_contacts"] = session.scalar(
                select(func.count())
                .select_from(Inquiry)
                .where(Inquiry.status == "closed", Inquiry.closed_at.is_(None))
            )
            categories["undated_applications"] = session.scalar(
                select(func.count())
                .select_from(JobApplication)
                .where(JobApplication.status == "rejected", JobApplication.closed_at.is_(None))
            )
            categories["undated_emails"] = session.scalar(
                select(func.count())
                .select_from(OutboxEmail)
                .where(
                    OutboxEmail.status.in_(("sent", "failed", "skipped", "cancelled")),
                    OutboxEmail.completed_at.is_(None),
                )
            )
        if apply and not categories["applications"]["basis_pending"]:
            for id in eligible:
                if erase(
                    session,
                    id,
                    eligible=lambda row: (
                        row.status == "rejected"
                        and row.closed_at is not None
                        and months_after(row.closed_at, settings.retention_application_months) < now
                    ),
                ):
                    categories["applications"]["deleted"] += 1
        with session.begin():
            holds.lock(session)
            condition = (EmailEvent.received_at < email_cutoff) & ~exists().where(
                OutboxEmail.id == EmailEvent.outbox_id,
                or_(
                    holds.held("email", OutboxEmail.id.cast(Text)),
                    parent_held("subscriber", OutboxEmail.subscriber_id),
                    parent_held("application", OutboxEmail.application_id),
                    parent_held("contact", OutboxEmail.inquiry_id),
                ),
            )
            ids = list(session.scalars(select(EmailEvent.id).where(condition)))
            categories["email_events"] = report(ids, [], apply, include_ids)
            if apply:
                session.execute(delete(EmailEvent).where(EmailEvent.id.in_(ids)))
        from app.services.retention_files import clean_files

        categories.update(
            clean_files(session, settings, now=now, apply=apply, include_ids=include_ids)
        )
    return result
