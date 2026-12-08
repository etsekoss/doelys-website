"""Newsletter subscriptions: double opt-in, tokens, unsubscription and administration."""

import hashlib
import logging
import secrets
from datetime import timedelta
from uuid import UUID

from sqlalchemy import Text, delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import (
    AdminAuditEvent,
    NewsletterAttempt,
    NewsletterExclusion,
    NewsletterSubscriber,
    OutboxEmail,
)
from app.schemas.newsletter import (
    SubscriberCounts,
    SubscriberInfo,
    SubscriberPage,
    SubscriptionCreate,
)
from app.services import retention_holds as holds
from app.services.auth import AuthContext, require_permission

logger = logging.getLogger(__name__)

CONFIRMATION_LIFETIME = timedelta(hours=48)
# One confirmation email per address in this interval, whatever the number of requests.
CONFIRMATION_INTERVAL = timedelta(minutes=10)
SUBSCRIPTION_LOCK = 40
PAGE_SIZE = 25


class NewsletterError(Exception):
    def __init__(
        self, status_code: int, code: str | None = None, fields: list[tuple[str, str]] | None = None
    ) -> None:
        self.status_code = status_code
        self.code = code
        self.fields = fields or []
        super().__init__(code or str(status_code))


class TooManySubscriptionsError(Exception):
    pass


def new_token() -> tuple[str, str]:
    """Return a random token and the hash that is stored instead of it."""
    token = secrets.token_urlsafe(32)
    return token, token_hash(token)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def normalized(email: str) -> str:
    """The whole address, trimmed and lowercased; no provider-specific equivalences."""
    return email.strip().lower()


def audit(session: Session, current: AuthContext, action: str, target: UUID | None) -> None:
    session.add(AdminAuditEvent(actor_id=current.info.user.id, action=action, target_id=target))


def cancel_pending(session: Session, subscriber_id: UUID, kinds: tuple[str, ...]) -> None:
    """Stop emails not yet sent; their clear tokens are erased with them."""
    session.execute(
        update(OutboxEmail)
        .where(
            OutboxEmail.subscriber_id == subscriber_id,
            OutboxEmail.status == "pending",
            OutboxEmail.kind.in_(kinds),
        )
        .values(status="skipped", secret=None, completed_at=func.now())
    )


def subscribe(
    session: Session, data: SubscriptionCreate, client_hash: str, max_per_hour: int
) -> None:
    """Record a subscription request. The outcome is never revealed to the visitor.

    A confirmation email is queued for a new, pending or unsubscribed address; an active or
    suppressed address receives nothing. Requests are limited per network.
    """
    email = normalized(data.email)
    with session.begin():
        # One request at a time, so that limits and duplicates are counted correctly.
        session.execute(select(func.pg_advisory_xact_lock(SUBSCRIPTION_LOCK)))
        recent = session.scalar(
            select(func.count()).where(
                NewsletterAttempt.client_hash == client_hash,
                NewsletterAttempt.created_at > func.now() - timedelta(hours=1),
            )
        )
        if recent >= max_per_hour:
            logger.warning("Subscription refused: hourly limit reached by %s", client_hash[:12])
            raise TooManySubscriptionsError
        session.add(NewsletterAttempt(client_hash=client_hash))
        exclusion = session.get(NewsletterExclusion, email)
        if exclusion is not None and exclusion.reason != "unsubscribed":
            return
        subscriber = session.scalar(
            select(NewsletterSubscriber)
            .where(NewsletterSubscriber.email == email)
            .with_for_update()
        )
        if subscriber is not None and subscriber.status in ("active", "suppressed"):
            logger.info("Subscription request for an existing address ignored")
            return
        now = session.scalar(select(func.now()))
        sent = subscriber.confirmation_sent_at if subscriber is not None else None
        if sent is not None and sent > now - CONFIRMATION_INTERVAL:
            logger.info("Confirmation email recently sent: request ignored")
            return
        token, hashed = new_token()
        values = {
            "locale": data.locale,
            "status": "pending",
            "consent_version": data.consent_version,
            "consent_at": func.now(),
            "confirmation_token_hash": hashed,
            "confirmation_expires_at": func.now() + CONFIRMATION_LIFETIME,
            "confirmation_sent_at": func.now(),
            "client_hash": client_hash,
            "updated_at": func.now(),
        }
        if subscriber is None:
            subscriber = NewsletterSubscriber(email=email, **values)
            session.add(subscriber)
            session.flush()
        else:
            # A new request after unsubscribing needs a new consent and a new confirmation.
            for key, value in values.items():
                setattr(subscriber, key, value)
            cancel_pending(session, subscriber.id, ("newsletter_confirmation",))
        session.add(
            OutboxEmail(
                kind="newsletter_confirmation",
                subscriber_id=subscriber.id,
                locale=data.locale,
                secret=token,
            )
        )
    logger.info("Subscription request recorded")


def confirm(session: Session, token: str) -> bool:
    """Activate the subscription of a valid confirmation token, which then stops working."""
    with session.begin():
        subscriber = session.scalar(
            select(NewsletterSubscriber)
            .where(
                NewsletterSubscriber.confirmation_token_hash == token_hash(token),
                NewsletterSubscriber.confirmation_expires_at > func.now(),
                NewsletterSubscriber.status == "pending",
            )
            .with_for_update()
        )
        if subscriber is None:
            return False
        subscriber_id = subscriber.id
        subscriber.status = "active"
        subscriber.confirmed_at = func.now()
        subscriber.confirmation_token_hash = None
        subscriber.confirmation_expires_at = None
        subscriber.updated_at = func.now()
        session.execute(
            delete(NewsletterExclusion).where(NewsletterExclusion.email == subscriber.email)
        )
    logger.info("Subscription %s confirmed", subscriber_id)
    return True


def mark_unsubscribed(session: Session, subscriber: NewsletterSubscriber) -> None:
    if subscriber.status in ("pending", "active"):
        subscriber.status = "unsubscribed"
        subscriber.unsubscribed_at = func.now()
        subscriber.confirmation_token_hash = None
        subscriber.confirmation_expires_at = None
        subscriber.updated_at = func.now()
    # Emails still waiting are excluded at once; one already handed to the provider cannot be.
    cancel_pending(session, subscriber.id, ("newsletter_confirmation", "campaign"))
    remember_exclusion(session, subscriber)


def remember_exclusion(session, subscriber, reason="unsubscribed"):
    statement = pg_insert(NewsletterExclusion).values(email=subscriber.email, reason=reason)
    if reason == "unsubscribed":
        statement = statement.on_conflict_do_nothing()
    else:
        statement = statement.on_conflict_do_update(
            index_elements=[NewsletterExclusion.email], set_={"reason": reason}
        )
    session.execute(statement)


def unsubscribe(session: Session, token: str) -> bool:
    """Unsubscribe the recipient of a campaign email. Repeating it changes nothing."""
    with session.begin():
        subscriber_id = session.scalar(
            select(OutboxEmail.subscriber_id).where(
                OutboxEmail.unsubscribe_token_hash == token_hash(token)
            )
        )
        if subscriber_id is None:
            return False
        subscriber = session.get(NewsletterSubscriber, subscriber_id, with_for_update=True)
        if subscriber is None:
            return False
        mark_unsubscribed(session, subscriber)
    logger.info("Subscriber %s unsubscribed", subscriber_id)
    return True


def subscriber_counts(session: Session) -> SubscriberCounts:
    counts = SubscriberCounts()
    rows = session.execute(
        select(NewsletterSubscriber.status, NewsletterSubscriber.locale, func.count()).group_by(
            NewsletterSubscriber.status, NewsletterSubscriber.locale
        )
    )
    for status, locale, count in rows:
        setattr(counts, status, getattr(counts, status) + count)
        if status == "active":
            setattr(counts, f"active_{locale}", count)
    return counts


def list_subscribers(
    session: Session,
    current: AuthContext,
    *,
    query: str = "",
    status: str | None = None,
    locale: str | None = None,
    page: int = 1,
) -> SubscriberPage:
    require_permission(current, "newsletter")
    filters = []
    if query:
        filters.append(NewsletterSubscriber.email.contains(query.strip().lower(), autoescape=True))
    if status:
        filters.append(NewsletterSubscriber.status == status)
    if locale:
        filters.append(NewsletterSubscriber.locale == locale)
    with session.begin():
        total = session.scalar(
            select(func.count()).select_from(NewsletterSubscriber).where(*filters)
        )
        rows = session.scalars(
            select(NewsletterSubscriber)
            .where(*filters)
            .order_by(NewsletterSubscriber.created_at.desc(), NewsletterSubscriber.id.desc())
            .offset((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
        ).all()
        return SubscriberPage(
            items=[SubscriberInfo.model_validate(row) for row in rows],
            total=total,
            page=page,
            page_size=PAGE_SIZE,
            counts=subscriber_counts(session),
        )


def locked_subscriber(session: Session, subscriber_id: UUID) -> NewsletterSubscriber:
    subscriber = session.get(NewsletterSubscriber, subscriber_id, with_for_update=True)
    if subscriber is None:
        raise NewsletterError(404)
    return subscriber


def unsubscribe_by_admin(
    session: Session, current: AuthContext, subscriber_id: UUID
) -> SubscriberInfo:
    require_permission(current, "newsletter")
    with session.begin():
        subscriber = locked_subscriber(session, subscriber_id)
        mark_unsubscribed(session, subscriber)
        audit(session, current, "newsletter_subscriber_unsubscribed", subscriber_id)
        session.flush()
        session.refresh(subscriber)
        return SubscriberInfo.model_validate(subscriber)


def erase_subscriber(session: Session, current: AuthContext, subscriber_id: UUID) -> None:
    """Erase the profile and retain only the minimal do-not-send entry."""
    require_permission(current, "newsletter")
    require_permission(current, "newsletter_deletion")
    with session.begin():
        holds.lock(session)
        if holds.is_held(session, "subscriber", subscriber_id) or session.scalar(
            select(OutboxEmail.id)
            .where(
                OutboxEmail.subscriber_id == subscriber_id,
                holds.held("email", OutboxEmail.id.cast(Text)),
            )
            .limit(1)
        ):
            raise NewsletterError(409, "retention_hold")
        subscriber = locked_subscriber(session, subscriber_id)
        remember_exclusion(session, subscriber, subscriber.suppression_reason or "unsubscribed")
        cancel_pending(session, subscriber.id, ("newsletter_confirmation", "campaign"))
        session.execute(delete(OutboxEmail).where(OutboxEmail.subscriber_id == subscriber_id))
        session.execute(
            delete(NewsletterSubscriber).where(NewsletterSubscriber.id == subscriber_id)
        )
        audit(session, current, "newsletter_subscriber_erased", subscriber_id)


def suppress(session: Session, subscriber_id: UUID, reason: str) -> None:
    """Stop every future email to an address the provider reports as failing or complaining."""
    subscriber = session.get(NewsletterSubscriber, subscriber_id, with_for_update=True)
    if subscriber is None or subscriber.status == "suppressed":
        return
    subscriber.status = "suppressed"
    subscriber.suppressed_at = func.now()
    subscriber.suppression_reason = reason
    subscriber.confirmation_token_hash = None
    subscriber.confirmation_expires_at = None
    subscriber.updated_at = func.now()
    cancel_pending(session, subscriber.id, ("newsletter_confirmation", "campaign"))
    remember_exclusion(session, subscriber, reason)


def housekeeping(session: Session) -> None:
    """Compatibility entry point; all retention policy and simulation live in one service."""
    from app.config import RetentionSettings
    from app.services.retention import clean_newsletter

    settings = RetentionSettings()
    return clean_newsletter(session, settings, apply=settings.retention_purge_enabled)
