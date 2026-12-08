"""Newsletter campaigns: drafts, previews, test sends, scheduling and sending state."""

import logging
from datetime import timedelta
from functools import cache
from pathlib import Path
from uuid import UUID

from sqlalchemy import exists, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, selectinload

from app.config import ReplySettings, SiteSettings
from app.models import (
    AdminAuditEvent,
    CampaignStatus,
    EditorialMedia,
    EmailEvent,
    Locale,
    NewsletterCampaign,
    NewsletterCampaignVersion,
    NewsletterSubscriber,
    OutboxEmail,
)
from app.schemas.editorial import ImageBlock, MediaInfo, block_texts
from app.schemas.newsletter import (
    Audience,
    CampaignContent,
    CampaignInfo,
    CampaignPage,
    CampaignSave,
    CampaignStats,
    CampaignSummary,
    CampaignVersionInfo,
    EmailPreview,
    RevisionAction,
    ScheduleAction,
    TestSend,
)
from app.services.auth import AuthContext, require_permission
from app.services.editorial_media import path_for
from app.services.newsletter import NewsletterError, audit, new_token, normalized
from app.services.newsletter_render import UNSUBSCRIBE_PATHS, render_campaign

logger = logging.getLogger(__name__)

LOCALES: tuple[Locale, ...] = ("fr", "en")
PAGE_SIZE = 20
TESTS_PER_HOUR = 10
SAVE_AUDIT_WINDOW = timedelta(minutes=15)
LATEST_SCHEDULE = timedelta(days=365)
LAUNCH_BATCH = 1000
# States in which the frozen emails may reach someone: their images must stay reachable.
DELIVERABLE: tuple[CampaignStatus, ...] = ("scheduled", "sending", "paused", "sent")
get_site_settings = cache(SiteSettings)
get_reply_settings = cache(ReplySettings)


def site_url() -> str:
    return get_site_settings().site_url


def empty_content() -> dict:
    return CampaignContent().model_dump(mode="json")


def stats_for(session: Session, campaign_ids: list[UUID]) -> dict[UUID, CampaignStats]:
    result = {campaign_id: CampaignStats() for campaign_id in campaign_ids}
    if not campaign_ids:
        return result
    rows = session.execute(
        select(OutboxEmail.campaign_id, OutboxEmail.status, func.count())
        .where(OutboxEmail.campaign_id.in_(campaign_ids), OutboxEmail.kind == "campaign")
        .group_by(OutboxEmail.campaign_id, OutboxEmail.status)
    )
    for campaign_id, status, count in rows:
        setattr(result[campaign_id], status, count)
    delivered = session.execute(
        select(OutboxEmail.campaign_id, func.count())
        .where(
            OutboxEmail.campaign_id.in_(campaign_ids),
            OutboxEmail.kind == "campaign",
            OutboxEmail.delivered_at.is_not(None),
        )
        .group_by(OutboxEmail.campaign_id)
    )
    for campaign_id, count in delivered:
        result[campaign_id].delivered = count
    events = session.execute(
        select(OutboxEmail.campaign_id, EmailEvent.type, func.count(func.distinct(OutboxEmail.id)))
        .join(OutboxEmail, OutboxEmail.id == EmailEvent.outbox_id)
        .where(
            OutboxEmail.campaign_id.in_(campaign_ids),
            OutboxEmail.kind == "campaign",
            EmailEvent.type.in_(("email.bounced", "email.complained")),
        )
        .group_by(OutboxEmail.campaign_id, EmailEvent.type)
    )
    for campaign_id, kind, count in events:
        setattr(result[campaign_id], "bounced" if kind == "email.bounced" else "complained", count)
    return result


def content_of(version: NewsletterCampaignVersion) -> CampaignContent:
    """The frozen content once scheduled, the draft before."""
    source = version.snapshot if version.snapshot is not None else version.draft
    return CampaignContent.model_validate(
        {key: value for key, value in source.items() if key != "media_ids"}
    )


def campaign_info(session: Session, campaign: NewsletterCampaign) -> CampaignInfo:
    return CampaignInfo(
        id=campaign.id,
        name=campaign.name,
        status=campaign.status,
        revision=campaign.revision,
        scheduled_at=campaign.scheduled_at,
        launched_at=campaign.launched_at,
        completed_at=campaign.completed_at,
        created_at=campaign.created_at,
        updated_at=campaign.updated_at,
        versions=[
            CampaignVersionInfo(
                locale=version.locale,
                enabled=version.enabled,
                content=content_of(version),
                frozen=version.snapshot is not None,
            )
            for version in campaign.versions
        ],
        stats=stats_for(session, [campaign.id])[campaign.id],
    )


def version_of(campaign: NewsletterCampaign, locale: Locale) -> NewsletterCampaignVersion:
    return next(version for version in campaign.versions if version.locale == locale)


def locked_campaign(session: Session, campaign_id: UUID) -> NewsletterCampaign:
    campaign = session.get(NewsletterCampaign, campaign_id, with_for_update=True)
    if campaign is None:
        raise NewsletterError(404)
    return campaign


def check_revision(campaign: NewsletterCampaign, expected: int) -> None:
    if campaign.revision != expected:
        raise NewsletterError(409)


def create_campaign(session: Session, current: AuthContext) -> CampaignInfo:
    require_permission(current, "newsletter")
    with session.begin():
        campaign = NewsletterCampaign(
            versions=[
                NewsletterCampaignVersion(locale="fr", enabled=True, draft=empty_content()),
                NewsletterCampaignVersion(locale="en", enabled=False, draft=empty_content()),
            ]
        )
        session.add(campaign)
        session.flush()
        audit(session, current, "newsletter_campaign_created", campaign.id)
        session.refresh(campaign)
        return campaign_info(session, campaign)


def list_campaigns(
    session: Session, current: AuthContext, *, status: str | None = None, page: int = 1
) -> CampaignPage:
    require_permission(current, "newsletter")
    filters = [NewsletterCampaign.status == status] if status else []
    with session.begin():
        total = session.scalar(select(func.count()).select_from(NewsletterCampaign).where(*filters))
        campaigns = session.scalars(
            select(NewsletterCampaign)
            .options(selectinload(NewsletterCampaign.versions))
            .where(*filters)
            .order_by(NewsletterCampaign.created_at.desc(), NewsletterCampaign.id.desc())
            .offset((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
        ).all()
        stats = stats_for(session, [campaign.id for campaign in campaigns])
        return CampaignPage(
            items=[
                CampaignSummary(
                    id=campaign.id,
                    name=campaign.name,
                    status=campaign.status,
                    subjects={
                        version.locale: content_of(version).subject for version in campaign.versions
                    },
                    languages=[version.locale for version in campaign.versions if version.enabled],
                    scheduled_at=campaign.scheduled_at,
                    launched_at=campaign.launched_at,
                    completed_at=campaign.completed_at,
                    updated_at=campaign.updated_at,
                    stats=stats[campaign.id],
                )
                for campaign in campaigns
            ],
            total=total,
            page=page,
            page_size=PAGE_SIZE,
        )


def read_campaign(session: Session, current: AuthContext, campaign_id: UUID) -> CampaignInfo:
    require_permission(current, "newsletter")
    with session.begin():
        campaign = session.get(NewsletterCampaign, campaign_id)
        if campaign is None:
            raise NewsletterError(404)
        return campaign_info(session, campaign)


def save_campaign(
    session: Session, current: AuthContext, campaign_id: UUID, data: CampaignSave
) -> CampaignInfo:
    """Save the drafts. Only a draft campaign can change; an identical save keeps the revision."""
    require_permission(current, "newsletter")
    with session.begin():
        campaign = locked_campaign(session, campaign_id)
        if campaign.status != "draft":
            raise NewsletterError(409, "locked")
        check_revision(campaign, data.expected_revision)
        wanted = {
            locale: (
                getattr(data, locale).enabled,
                getattr(data, locale).content.model_dump(mode="json"),
            )
            for locale in LOCALES
        }
        current_values = {
            version.locale: (version.enabled, version.draft) for version in campaign.versions
        }
        if wanted == current_values and data.name == campaign.name:
            return campaign_info(session, campaign)
        for version in campaign.versions:
            version.enabled, version.draft = wanted[version.locale]
        campaign.name = data.name
        campaign.revision += 1
        campaign.updated_at = func.now()
        # Autosave writes often: one audit event per person, campaign and quarter of an hour.
        recent = session.scalar(
            select(
                exists().where(
                    AdminAuditEvent.actor_id == current.info.user.id,
                    AdminAuditEvent.target_id == campaign.id,
                    AdminAuditEvent.action == "newsletter_campaign_saved",
                    AdminAuditEvent.created_at > func.now() - SAVE_AUDIT_WINDOW,
                )
            )
        )
        if not recent:
            audit(session, current, "newsletter_campaign_saved", campaign.id)
        session.flush()
        session.refresh(campaign)
        return campaign_info(session, campaign)


def preview(
    session: Session, current: AuthContext, campaign_id: UUID, locale: Locale, media: str | None
) -> EmailPreview:
    """The email of this version, with an unsubscribe link that carries no token.

    `media` lets the back-office show images that are not public yet; the rest is identical.
    """
    require_permission(current, "newsletter")
    with session.begin():
        campaign = session.get(NewsletterCampaign, campaign_id)
        if campaign is None:
            raise NewsletterError(404)
        content = content_of(version_of(campaign, locale))
    base = site_url()
    rendered = render_campaign(
        content,
        locale,
        base,
        f"{base}/{locale}/newsletter/{UNSUBSCRIBE_PATHS[locale]}",
        media,
        get_reply_settings().email_reply_to_contact,
    )
    return EmailPreview(
        subject=rendered.subject,
        preheader=rendered.preheader,
        html=rendered.html,
        text=rendered.text,
    )


def issues(session: Session, version: NewsletterCampaignVersion) -> list[tuple[str, str]]:
    """What prevents this version from being sent, by field."""
    content = content_of(version)
    prefix = version.locale
    found: list[tuple[str, str]] = []
    if not content.subject.strip():
        found.append((f"{prefix}.subject", "required"))
    if not content.blocks:
        found.append((f"{prefix}.blocks", "required"))
    images = {block.media_id for block in content.blocks if isinstance(block, ImageBlock)}
    known = (
        set(session.scalars(select(EditorialMedia.id).where(EditorialMedia.id.in_(images))))
        if images
        else set()
    )
    for index, block in enumerate(content.blocks):
        if isinstance(block, ImageBlock):
            if block.media_id not in known:
                found.append((f"{prefix}.blocks.{index}.media_id", "required"))
            if not block.alt.strip():
                found.append((f"{prefix}.blocks.{index}.alt", "required"))
        else:
            texts = [text.strip() for text in block_texts(block)]
            if not texts or not (all(texts) if block.type == "list" else any(texts)):
                found.append((f"{prefix}.blocks.{index}", "empty"))
    return found


def send_test(session: Session, current: AuthContext, campaign_id: UUID, data: TestSend) -> None:
    """Queue one email to the given address, marked as a test, with an inactive unsubscribe link."""
    require_permission(current, "newsletter")
    with session.begin():
        campaign = locked_campaign(session, campaign_id)
        session.execute(select(func.pg_advisory_xact_lock(32)))
        if campaign.status in ("sent", "cancelled"):
            raise NewsletterError(409, "locked")
        problems = issues(session, version_of(campaign, data.locale))
        if problems:
            raise NewsletterError(422, "campaign_incomplete", problems)
        recent = session.scalar(
            select(func.count()).where(
                AdminAuditEvent.target_id == campaign_id,
                AdminAuditEvent.action == "newsletter_campaign_test_sent",
                AdminAuditEvent.created_at > func.now() - timedelta(hours=1),
            )
        )
        if recent >= TESTS_PER_HOUR:
            raise NewsletterError(429, "too_many_tests")
        session.add(
            OutboxEmail(
                kind="campaign_test",
                campaign_id=campaign_id,
                locale=data.locale,
                to_address=normalized(data.address),
                content_snapshot=content_of(version_of(campaign, data.locale)).model_dump(
                    mode="json"
                ),
            )
        )
        audit(session, current, "newsletter_campaign_test_sent", campaign_id)


def audience(session: Session, current: AuthContext) -> Audience:
    require_permission(current, "newsletter")
    with session.begin():
        counts = dict(
            session.execute(
                select(NewsletterSubscriber.locale, func.count())
                .where(NewsletterSubscriber.status == "active")
                .group_by(NewsletterSubscriber.locale)
            ).all()
        )
    return Audience(fr=counts.get("fr", 0), en=counts.get("en", 0))


def schedule(
    session: Session, current: AuthContext, campaign_id: UUID, data: ScheduleAction
) -> CampaignInfo:
    """Freeze the enabled versions and plan the sending, now or at the chosen time."""
    require_permission(current, "newsletter")
    with session.begin():
        campaign = locked_campaign(session, campaign_id)
        session.execute(select(func.pg_advisory_xact_lock(32)))
        if campaign.status != "draft":
            raise NewsletterError(409, "locked")
        check_revision(campaign, data.expected_revision)
        enabled = [version for version in campaign.versions if version.enabled]
        problems = [] if enabled else [("languages", "required")]
        for version in enabled:
            problems.extend(issues(session, version))
        now = session.scalar(select(func.now()))
        at = data.at or now
        if at < now - timedelta(minutes=1):
            problems.append(("scheduled_at", "past"))
        elif at > now + LATEST_SCHEDULE:
            problems.append(("scheduled_at", "too_late"))
        if problems:
            raise NewsletterError(422, "campaign_incomplete", problems)
        for version in campaign.versions:
            if version.enabled:
                content = content_of(version)
                media = sorted(
                    {
                        str(block.media_id)
                        for block in content.blocks
                        if isinstance(block, ImageBlock)
                    }
                )
                version.snapshot = content.model_dump(mode="json") | {"media_ids": media}
            else:
                version.snapshot = None
        campaign.status = "scheduled"
        campaign.scheduled_at = max(at, now)
        campaign.revision += 1
        campaign.updated_at = func.now()
        audit(session, current, "newsletter_campaign_scheduled", campaign.id)
        session.flush()
        session.refresh(campaign)
        return campaign_info(session, campaign)


TRANSITIONS = {
    "unschedule": ({"scheduled"}, "draft", "newsletter_campaign_unscheduled"),
    "pause": ({"sending"}, "paused", "newsletter_campaign_paused"),
    "resume": ({"paused"}, "sending", "newsletter_campaign_resumed"),
    "cancel": ({"scheduled", "sending", "paused"}, "cancelled", "newsletter_campaign_cancelled"),
}


def transition(
    session: Session, current: AuthContext, campaign_id: UUID, action: str, data: RevisionAction
) -> CampaignInfo:
    require_permission(current, "newsletter")
    allowed, target, event = TRANSITIONS[action]
    with session.begin():
        campaign = locked_campaign(session, campaign_id)
        check_revision(campaign, data.expected_revision)
        if campaign.status not in allowed:
            raise NewsletterError(409, "invalid_state")
        if action == "unschedule":
            campaign.scheduled_at = None
            for version in campaign.versions:
                version.snapshot = None
        if action == "cancel":
            session.execute(
                update(OutboxEmail)
                .where(
                    OutboxEmail.campaign_id == campaign_id,
                    OutboxEmail.kind == "campaign",
                    OutboxEmail.status == "pending",
                )
                .values(
                    status="cancelled", secret=None, dispatch_payload=None, completed_at=func.now()
                )
            )
            campaign.completed_at = func.now()
        campaign.status = target
        campaign.revision += 1
        campaign.updated_at = func.now()
        audit(session, current, event, campaign.id)
        session.flush()
        session.refresh(campaign)
        return campaign_info(session, campaign)


def delete_campaign(session: Session, current: AuthContext, campaign_id: UUID) -> None:
    """Delete a campaign that was never scheduled. Reserved to administrators."""
    require_permission(current, "newsletter")
    require_permission(current, "newsletter_deletion")
    with session.begin():
        campaign = locked_campaign(session, campaign_id)
        if campaign.status != "draft":
            raise NewsletterError(409, "not_draft")
        session.delete(campaign)
        audit(session, current, "newsletter_campaign_deleted", campaign_id)


def launch_due(session: Session) -> bool:
    """Start the next scheduled campaign whose time has come. Return whether one started.

    Recipients are the active subscribers of each enabled language at this moment. Each gets its
    own email and unsubscribe token; the unique index keeps one email per subscriber.
    """
    with session.begin():
        campaign = session.scalar(
            select(NewsletterCampaign)
            .where(
                NewsletterCampaign.status == "scheduled",
                NewsletterCampaign.scheduled_at <= func.now(),
            )
            .order_by(NewsletterCampaign.scheduled_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if campaign is None:
            return False
        rows = []
        for version in campaign.versions:
            if not version.enabled or version.snapshot is None:
                continue
            subscribers = session.scalars(
                select(NewsletterSubscriber.id).where(
                    NewsletterSubscriber.status == "active",
                    NewsletterSubscriber.locale == version.locale,
                )
            )
            for subscriber_id in subscribers:
                token, hashed = new_token()
                rows.append(
                    {
                        "kind": "campaign",
                        "campaign_id": campaign.id,
                        "subscriber_id": subscriber_id,
                        "locale": version.locale,
                        "priority": 1,
                        "secret": token,
                        "unsubscribe_token_hash": hashed,
                    }
                )
        for start in range(0, len(rows), LAUNCH_BATCH):
            session.execute(
                pg_insert(OutboxEmail)
                .values(rows[start : start + LAUNCH_BATCH])
                .on_conflict_do_nothing()
            )
        campaign.status = "sending"
        campaign.launched_at = func.now()
        campaign.updated_at = func.now()
        campaign_id = campaign.id
    logger.info("Campaign %s started for %d recipient(s)", campaign_id, len(rows))
    return True


def complete_finished(session: Session) -> None:
    """Mark as sent the campaigns with no email left to send."""
    with session.begin():
        session.execute(
            update(NewsletterCampaign)
            .where(
                NewsletterCampaign.status == "sending",
                ~exists().where(
                    OutboxEmail.campaign_id == NewsletterCampaign.id,
                    OutboxEmail.kind == "campaign",
                    OutboxEmail.status == "pending",
                ),
            )
            .values(status="sent", completed_at=func.now(), updated_at=func.now())
        )


def media_is_public(session: Session, media_id: UUID, locale: Locale) -> bool:
    """Whether an email of this language that shows the image may have reached someone.

    That is the case once a campaign containing it is scheduled or launched, or once a test of
    a version containing it was requested. Before, the image stays private.
    """
    version = NewsletterCampaignVersion
    frozen = (
        select(version.id)
        .join(NewsletterCampaign, NewsletterCampaign.id == version.campaign_id)
        .where(
            version.locale == locale,
            version.snapshot["media_ids"].contains([str(media_id)]),
            or_(
                NewsletterCampaign.status.in_(DELIVERABLE),
                NewsletterCampaign.launched_at.is_not(None),
            ),
        )
    )
    tested = select(OutboxEmail.id).where(
        OutboxEmail.kind == "campaign_test",
        OutboxEmail.locale == locale,
        OutboxEmail.content_snapshot.contains({"blocks": [{"media_id": str(media_id)}]}),
    )
    return bool(session.scalar(select(or_(frozen.exists(), tested.exists()))))


def public_media_path(session: Session, media_id: UUID, locale: Locale) -> Path:
    with session.begin():
        if not media_is_public(session, media_id, locale):
            raise NewsletterError(404)
        if session.get(EditorialMedia, media_id) is None or not path_for(media_id).is_file():
            raise NewsletterError(404)
    return path_for(media_id)


def private_media_path(session: Session, current: AuthContext, media_id: UUID) -> Path:
    """Images of the library, for composing and previewing a campaign."""
    require_permission(current, "newsletter")
    with session.begin():
        if session.get(EditorialMedia, media_id) is None or not path_for(media_id).is_file():
            raise NewsletterError(404)
    return path_for(media_id)


def list_media(session: Session, current: AuthContext) -> list[MediaInfo]:
    """The library, read-only: adding or removing images remains a media permission."""
    require_permission(current, "newsletter")
    with session.begin():
        return [
            MediaInfo.model_validate(media)
            for media in session.scalars(
                select(EditorialMedia)
                .order_by(EditorialMedia.created_at.desc(), EditorialMedia.id.desc())
                .limit(1000)
            )
        ]
