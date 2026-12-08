from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    MetaData,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

InquiryKind = Literal["contact", "quote"]
InquiryStatus = Literal["new", "in_progress", "closed"]
Locale = Literal["fr", "en"]
EmailKind = Literal[
    "notification",
    "acknowledgement",
    "newsletter_confirmation",
    "campaign",
    "campaign_test",
    "application_acknowledgement",
    "application_notification",
]
EmailStatus = Literal["pending", "sent", "failed", "skipped", "cancelled"]
SubscriberStatus = Literal["pending", "active", "unsubscribed", "suppressed"]
SuppressionReason = Literal["bounce", "complaint", "manual"]
CampaignStatus = Literal["draft", "scheduled", "sending", "paused", "sent", "cancelled"]
EMAIL_KINDS = (
    "notification",
    "acknowledgement",
    "newsletter_confirmation",
    "campaign",
    "campaign_test",
    "application_acknowledgement",
    "application_notification",
)
APPLICATION_STATUSES = ("received", "reviewing", "shortlisted", "interview", "selected", "rejected")
ApplicationStatus = Literal[
    "received", "reviewing", "shortlisted", "interview", "selected", "rejected"
]
EMAIL_STATUSES = ("pending", "sent", "failed", "skipped", "cancelled")
AdminRole = Literal["admin", "editor", "marketing", "recruiter"]


def choices(name: str, *values: str) -> Enum:
    """Text column restricted to the given values by a CHECK constraint."""
    return Enum(*values, name=name, native_enum=False, create_constraint=True, length=32)


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_name)s",
            "uq": "uq_%(table_name)s_%(column_0_N_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )
    type_annotation_map = {str: Text, datetime: DateTime(timezone=True)}  # noqa: RUF012


class Inquiry(Base):
    """A contact or quote request. This table is the source of truth."""

    __tablename__ = "inquiries"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    kind: Mapped[InquiryKind] = mapped_column(choices("kind", "contact", "quote"))
    status: Mapped[InquiryStatus] = mapped_column(
        choices("status", "new", "in_progress", "closed"), server_default="new"
    )
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    name: Mapped[str]
    email: Mapped[str] = mapped_column(index=True)
    message: Mapped[str]
    client_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    closed_at: Mapped[datetime | None] = mapped_column(index=True)

    emails: Mapped[list[OutboxEmail]] = relationship(
        back_populates="inquiry", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (Index("ix_inquiries_created_at_id", "created_at", "id"),)


class OutboxEmail(Base):
    """An email to send, written in the same transaction as the record that causes it.

    Contact emails belong to an inquiry; newsletter emails to a subscriber or a campaign.
    Transactional emails (priority 0) always go before campaign emails (priority 1).
    """

    __tablename__ = "outbox_emails"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    inquiry_id: Mapped[UUID | None] = mapped_column(ForeignKey("inquiries.id", ondelete="CASCADE"))
    application_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("job_applications.id", ondelete="CASCADE"), index=True
    )
    subscriber_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("newsletter_subscribers.id", ondelete="SET NULL"), index=True
    )
    campaign_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("newsletter_campaigns.id", ondelete="CASCADE")
    )
    kind: Mapped[EmailKind] = mapped_column(choices("kind", *EMAIL_KINDS))
    status: Mapped[EmailStatus] = mapped_column(
        choices("status", *EMAIL_STATUSES), server_default="pending"
    )
    locale: Mapped[Locale | None] = mapped_column(choices("locale", "fr", "en"))
    # Test sends only: the address typed by the administrator.
    to_address: Mapped[str | None]
    # Test sends keep the exact version queued, independent of subsequent draft changes.
    content_snapshot: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    priority: Mapped[int] = mapped_column(server_default="0")
    # Clear token placed in the email; erased as soon as the provider accepts it.
    secret: Mapped[str | None]
    unsubscribe_token_hash: Mapped[str | None] = mapped_column(unique=True)
    attempts: Mapped[int] = mapped_column(server_default="0")
    next_attempt_at: Mapped[datetime] = mapped_column(server_default=func.now())
    last_error: Mapped[str | None]
    provider_id: Mapped[str | None] = mapped_column(index=True)
    # Persisted before contacting the provider: retries must keep the exact payload and age.
    dispatch_payload: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    dispatch_started_at: Mapped[datetime | None]
    delivery_state: Mapped[str | None]
    delivery_event_at: Mapped[datetime | None]
    sent_at: Mapped[datetime | None]
    delivered_at: Mapped[datetime | None]
    completed_at: Mapped[datetime | None] = mapped_column(index=True)

    inquiry: Mapped[Inquiry | None] = relationship(back_populates="emails")

    __table_args__ = (
        UniqueConstraint("inquiry_id", "kind"),
        UniqueConstraint("application_id", "kind"),
        Index(
            "ix_outbox_emails_pending",
            "priority",
            "next_attempt_at",
            postgresql_where=status.column == "pending",
        ),
        Index("ix_outbox_emails_campaign_id_status", "campaign_id", "status"),
        # One email per subscriber and campaign, even if two launches race.
        Index(
            "uq_outbox_emails_campaign_subscriber",
            "campaign_id",
            "subscriber_id",
            unique=True,
            postgresql_where=kind.column == "campaign",
        ),
        CheckConstraint(
            "(kind IN ('notification', 'acknowledgement')) = (inquiry_id IS NOT NULL)"
            " AND (kind IN ('campaign', 'campaign_test')) = (campaign_id IS NOT NULL)"
            " AND (kind = 'campaign_test') = (to_address IS NOT NULL)"
            " AND (kind IN ('application_acknowledgement', 'application_notification'))"
            " = (application_id IS NOT NULL)",
            name="references",
        ),
    )


class NewsletterSubscriber(Base):
    """A newsletter address. Addresses are trimmed and lowercased, and appear only once."""

    __tablename__ = "newsletter_subscribers"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(unique=True)
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    status: Mapped[SubscriberStatus] = mapped_column(
        choices("subscriber_status", "pending", "active", "unsubscribed", "suppressed"),
        server_default="pending",
    )
    consent_version: Mapped[str]
    consent_at: Mapped[datetime] = mapped_column(server_default=func.now())
    confirmed_at: Mapped[datetime | None]
    unsubscribed_at: Mapped[datetime | None]
    suppressed_at: Mapped[datetime | None]
    suppression_reason: Mapped[SuppressionReason | None] = mapped_column(
        choices("suppression_reason", "bounce", "complaint", "manual")
    )
    confirmation_token_hash: Mapped[str | None] = mapped_column(unique=True)
    confirmation_expires_at: Mapped[datetime | None]
    confirmation_sent_at: Mapped[datetime | None]
    client_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())

    __table_args__ = (
        Index("ix_newsletter_subscribers_status_locale", "status", "locale"),
        Index("ix_newsletter_subscribers_created_at_id", "created_at", "id"),
    )


class NewsletterExclusion(Base):
    """Minimal do-not-send ledger; no profile, consent history, tokens or network fingerprint."""

    __tablename__ = "newsletter_exclusions"
    email: Mapped[str] = mapped_column(primary_key=True)
    reason: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class RetentionHold(Base):
    """Operator-managed legal hold. References identify a restricted external case file."""

    __tablename__ = "retention_holds"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    scope: Mapped[str] = mapped_column(index=True)
    target_id: Mapped[str] = mapped_column(server_default="*")
    reference: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    released_at: Mapped[datetime | None]


class NewsletterAttempt(Base):
    """A subscription request, counted to limit requests from one network."""

    __tablename__ = "newsletter_attempts"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    client_hash: Mapped[str] = mapped_column(index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class NewsletterCampaign(Base):
    __tablename__ = "newsletter_campaigns"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(server_default="")
    status: Mapped[CampaignStatus] = mapped_column(
        choices("campaign_status", "draft", "scheduled", "sending", "paused", "sent", "cancelled"),
        server_default="draft",
    )
    revision: Mapped[int] = mapped_column(server_default="1")
    scheduled_at: Mapped[datetime | None]
    launched_at: Mapped[datetime | None]
    completed_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())

    versions: Mapped[list[NewsletterCampaignVersion]] = relationship(
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="NewsletterCampaignVersion.locale",
    )

    __table_args__ = (
        Index("ix_newsletter_campaigns_status_scheduled_at", "status", "scheduled_at"),
        Index("ix_newsletter_campaigns_created_at_id", "created_at", "id"),
    )


class NewsletterCampaignVersion(Base):
    """One language of a campaign: an editable draft and the content frozen when scheduled."""

    __tablename__ = "newsletter_campaign_versions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    campaign_id: Mapped[UUID] = mapped_column(
        ForeignKey("newsletter_campaigns.id", ondelete="CASCADE")
    )
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    enabled: Mapped[bool] = mapped_column(server_default="true")
    draft: Mapped[dict] = mapped_column(JSONB)
    snapshot: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))

    __table_args__ = (UniqueConstraint("campaign_id", "locale"),)


class EmailEvent(Base):
    """A delivery event received from the provider, kept once to ignore replays."""

    __tablename__ = "email_events"

    id: Mapped[str] = mapped_column(primary_key=True)
    outbox_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("outbox_emails.id", ondelete="SET NULL"), index=True
    )
    type: Mapped[str]
    provider_id: Mapped[str | None] = mapped_column(index=True)
    occurred_at: Mapped[datetime | None]
    received_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class EmailTransportState(Base):
    """One shared DOELYS sending budget and cooldown, across both keys and all workers."""

    __tablename__ = "email_transport_state"

    id: Mapped[str] = mapped_column(primary_key=True)
    next_request_at: Mapped[datetime] = mapped_column(server_default=func.now())
    usage_day: Mapped[str] = mapped_column(server_default="")
    usage_month: Mapped[str] = mapped_column(server_default="")
    daily_requests: Mapped[int] = mapped_column(server_default="0")
    monthly_requests: Mapped[int] = mapped_column(server_default="0")


class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    username: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    totp_ciphertext: Mapped[str]
    last_totp_counter: Mapped[int] = mapped_column(server_default="-1")
    role: Mapped[AdminRole] = mapped_column(
        choices("role", "admin", "editor", "marketing", "recruiter")
    )
    is_active: Mapped[bool] = mapped_column(server_default="true")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("admin_users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(unique=True)
    csrf_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    last_seen_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime]
    revoked_at: Mapped[datetime | None]
    recovery_used: Mapped[bool] = mapped_column(server_default="false")


class AdminRecoveryCode(Base):
    __tablename__ = "admin_recovery_codes"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("admin_users.id", ondelete="CASCADE"), index=True
    )
    code_hash: Mapped[str] = mapped_column(unique=True)
    used_at: Mapped[datetime | None]


class AdminLoginBucket(Base):
    __tablename__ = "admin_login_buckets"

    key: Mapped[str] = mapped_column(primary_key=True)
    started_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)
    attempts: Mapped[int] = mapped_column(server_default="0")


class AdminAuditEvent(Base):
    __tablename__ = "admin_audit_events"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    actor_id: Mapped[UUID | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    action: Mapped[str]
    target_id: Mapped[UUID | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


AuthorKind = Literal["person", "organization"]


class EditorialAuthor(Base):
    __tablename__ = "editorial_authors"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name: Mapped[str]
    kind: Mapped[AuthorKind] = mapped_column(
        choices("author_kind", "person", "organization"), server_default="person"
    )
    bio_fr: Mapped[str] = mapped_column(server_default="")
    bio_en: Mapped[str] = mapped_column(server_default="")
    revision: Mapped[int] = mapped_column(server_default="1")


class EditorialCategory(Base):
    __tablename__ = "editorial_categories"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name_fr: Mapped[str]
    slug_fr: Mapped[str] = mapped_column(unique=True)
    name_en: Mapped[str] = mapped_column(server_default="")
    slug_en: Mapped[str | None] = mapped_column(unique=True)
    revision: Mapped[int] = mapped_column(server_default="1")


class EditorialMedia(Base):
    __tablename__ = "editorial_media"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    label: Mapped[str]
    width: Mapped[int]
    height: Mapped[int]
    size: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Publication(Base):
    __tablename__ = "publications"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    archived_at: Mapped[datetime | None]


class PublicationTranslation(Base):
    __tablename__ = "publication_translations"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    publication_id: Mapped[UUID] = mapped_column(ForeignKey("publications.id", ondelete="CASCADE"))
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    revision: Mapped[int] = mapped_column(server_default="1")
    draft: Mapped[dict] = mapped_column(JSONB)
    published: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    published_slug: Mapped[str | None]
    published_at: Mapped[datetime | None]
    # Draft revision captured by the last publication: a higher revision means unpublished changes.
    published_revision: Mapped[int | None]
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())
    featured: Mapped[bool] = mapped_column(server_default="false")

    __table_args__ = (
        UniqueConstraint("publication_id", "locale"),
        UniqueConstraint("locale", "published_slug"),
        Index(
            "uq_publication_featured_locale",
            "locale",
            unique=True,
            postgresql_where=featured.column.is_(True),
        ),
        Index("ix_publication_translations_published_at", "published_at"),
    )


class PublicationRedirect(Base):
    """Former public address of a translation, resolved to its current address."""

    __tablename__ = "publication_redirects"

    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"), primary_key=True)
    slug: Mapped[str] = mapped_column(primary_key=True)
    publication_id: Mapped[UUID] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class JobOffer(Base):
    __tablename__ = "job_offers"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    revision: Mapped[int] = mapped_column(server_default="1")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())
    closed_at: Mapped[datetime | None]
    archived_at: Mapped[datetime | None]
    versions: Mapped[list[JobTranslation]] = relationship(
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
        order_by="JobTranslation.locale",
    )


class JobTranslation(Base):
    __tablename__ = "job_translations"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    offer_id: Mapped[UUID] = mapped_column(ForeignKey("job_offers.id", ondelete="CASCADE"))
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    draft: Mapped[dict] = mapped_column(JSONB)
    published: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    published_slug: Mapped[str | None]
    published_at: Mapped[datetime | None]
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())

    __table_args__ = (
        UniqueConstraint("offer_id", "locale"),
        UniqueConstraint("locale", "published_slug"),
    )


class CareerSettings(Base):
    __tablename__ = "career_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    revision: Mapped[int] = mapped_column(server_default="1")
    spontaneous_enabled: Mapped[bool] = mapped_column(server_default="false")

    __table_args__ = (CheckConstraint("id = 1", name="singleton"),)


class JobApplication(Base):
    __tablename__ = "job_applications"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    submission_id: Mapped[UUID] = mapped_column(unique=True)
    request_digest: Mapped[str]
    kind: Mapped[str] = mapped_column(choices("application_kind", "offer", "spontaneous"))
    offer_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("job_offers.id", ondelete="SET NULL"), index=True
    )
    source_offer_id: Mapped[UUID | None]
    offer_title: Mapped[str]
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    first_name: Mapped[str]
    last_name: Mapped[str]
    email: Mapped[str]
    phone: Mapped[str]
    cover_letter: Mapped[str]
    linkedin: Mapped[str]
    portfolio: Mapped[str]
    desired_role: Mapped[str]
    privacy_version: Mapped[str]
    privacy_acknowledged_at: Mapped[datetime] = mapped_column(server_default=func.now())
    status: Mapped[ApplicationStatus] = mapped_column(
        choices("application_status", *APPLICATION_STATUSES), server_default="received"
    )
    revision: Mapped[int] = mapped_column(server_default="1")
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())
    cv_key: Mapped[UUID] = mapped_column(unique=True)
    cv_size: Mapped[int]
    cv_sha256: Mapped[str]
    document_state: Mapped[str] = mapped_column(
        choices("application_document_state", "clean", "deleting"), server_default="clean"
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)
    # Kept for previously configured operator deadlines; automatic retention also checks status.
    erase_after: Mapped[datetime | None] = mapped_column(index=True)
    closed_at: Mapped[datetime | None] = mapped_column(index=True)


class ApplicationAttempt(Base):
    __tablename__ = "application_attempts"

    key: Mapped[str] = mapped_column(primary_key=True)
    window: Mapped[datetime] = mapped_column(primary_key=True)
    hits: Mapped[int] = mapped_column(server_default="0")


class ApplicationNote(Base):
    __tablename__ = "application_notes"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        ForeignKey("job_applications.id", ondelete="CASCADE"), index=True
    )
    actor_id: Mapped[UUID | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    text: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ApplicationStatusEvent(Base):
    __tablename__ = "application_status_events"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        ForeignKey("job_applications.id", ondelete="CASCADE"), index=True
    )
    actor_id: Mapped[UUID | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    previous_status: Mapped[str | None] = mapped_column(
        choices("previous_application_status", *APPLICATION_STATUSES)
    )
    status: Mapped[ApplicationStatus] = mapped_column(
        choices("application_status", *APPLICATION_STATUSES)
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
