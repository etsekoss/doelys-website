"""Job offers only: no candidates, uploads or recruitment notifications."""

from datetime import timedelta
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import AdminAuditEvent, CareerSettings, JobOffer, JobTranslation, Locale
from app.schemas.careers import (
    CareerConfig,
    CareerConfigWrite,
    JobDraft,
    JobStatus,
    JobVersion,
    OfferAction,
    OfferInfo,
    OfferPage,
    OfferPublish,
    OfferSave,
    OfferSummary,
    OfferSummaryVersion,
    PublicOffer,
    PublicOfferCard,
    PublicOfferPage,
)
from app.schemas.editorial import SitemapEntry, block_texts
from app.services.auth import AuthContext, require_permission

PAGE_SIZE = 20


class CareerError(Exception):
    def __init__(
        self, status_code: int, code: str | None = None, fields: list[tuple[str, str]] | None = None
    ):
        self.status_code, self.code, self.fields = status_code, code, fields or []
        super().__init__(code or str(status_code))


def audit(session: Session, current: AuthContext, action: str, target: UUID | None) -> None:
    session.add(AdminAuditEvent(actor_id=current.info.user.id, action=action, target_id=target))


def status_of(offer: JobOffer, version: JobTranslation) -> JobStatus:
    if offer.archived_at is not None:
        return "archived"
    if offer.closed_at is not None:
        return "closed"
    if version.published is None:
        return "draft"
    return "published" if version.draft == version.published else "changed"


def info(offer: JobOffer) -> OfferInfo:
    return OfferInfo(
        id=offer.id,
        revision=offer.revision,
        created_at=offer.created_at,
        updated_at=offer.updated_at,
        closed_at=offer.closed_at,
        archived_at=offer.archived_at,
        versions=[
            JobVersion(
                locale=v.locale,
                status=status_of(offer, v),
                draft=JobDraft.model_validate(v.draft),
                published_at=v.published_at,
            )
            for v in offer.versions
        ],
    )


def version_of(offer: JobOffer, locale: Locale) -> JobTranslation | None:
    return next((v for v in offer.versions if v.locale == locale), None)


def locked(session: Session, offer_id: UUID, revision: int) -> JobOffer:
    offer = session.get(JobOffer, offer_id, with_for_update=True)
    if offer is None:
        raise CareerError(404)
    if offer.revision != revision:
        raise CareerError(409)
    return offer


def create(session: Session, current: AuthContext, locale: Locale) -> OfferInfo:
    require_permission(current, "careers")
    with session.begin():
        offer = JobOffer(
            versions=[JobTranslation(locale=locale, draft=JobDraft().model_dump(mode="json"))]
        )
        session.add(offer)
        session.flush()
        audit(session, current, "job_offer_created", offer.id)
        return info(offer)


def read(session: Session, current: AuthContext, offer_id: UUID) -> OfferInfo:
    require_permission(current, "careers")
    with session.begin():
        offer = session.get(JobOffer, offer_id)
        if offer is None:
            raise CareerError(404)
        return info(offer)


def list_offers(
    session: Session,
    current: AuthContext,
    *,
    q: str = "",
    status: JobStatus | None = None,
    locale: Locale | None = None,
    domain: str = "",
    contract: str = "",
    page: int = 1,
) -> OfferPage:
    require_permission(current, "careers")
    filters = [
        JobOffer.archived_at.is_not(None)
        if status == "archived"
        else JobOffer.archived_at.is_(None)
    ]
    version_filters = []
    if status == "closed":
        filters.append(JobOffer.closed_at.is_not(None))
    elif status in ("draft", "published", "changed"):
        filters.append(JobOffer.closed_at.is_(None))
        version_filters.append(
            JobTranslation.published.is_(None)
            if status == "draft"
            else JobTranslation.published.is_not(None)
        )
        if status != "draft":
            version_filters.append(
                JobTranslation.draft == JobTranslation.published
                if status == "published"
                else JobTranslation.draft != JobTranslation.published
            )
    if locale:
        version_filters.append(JobTranslation.locale == locale)
    if q.strip():
        version_filters.append(
            or_(
                *(
                    JobTranslation.draft[field].astext.icontains(q.strip(), autoescape=True)
                    for field in ("title", "location", "domain", "contract")
                )
            )
        )
    for field, value in (("domain", domain), ("contract", contract)):
        if value:
            version_filters.append(
                JobTranslation.draft[field].astext.icontains(value.strip(), autoescape=True)
            )
    if version_filters:
        filters.append(JobOffer.id.in_(select(JobTranslation.offer_id).where(*version_filters)))
    with session.begin():
        total = session.scalar(select(func.count()).select_from(JobOffer).where(*filters))
        offers = session.scalars(
            select(JobOffer)
            .where(*filters)
            .order_by(JobOffer.updated_at.desc(), JobOffer.id.desc())
            .offset((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
        ).all()
        return OfferPage(
            items=[
                OfferSummary(
                    id=o.id,
                    updated_at=o.updated_at,
                    versions=[
                        OfferSummaryVersion(
                            locale=v.locale,
                            status=status_of(o, v),
                            **{
                                field: v.draft.get(field, "")
                                for field in ("title", "location", "contract", "domain")
                            },
                        )
                        for v in o.versions
                    ],
                )
                for o in offers
            ],
            total=total,
            page=page,
            page_size=PAGE_SIZE,
        )


def save(
    session: Session, current: AuthContext, offer_id: UUID, locale: Locale, data: OfferSave
) -> OfferInfo:
    require_permission(current, "careers")
    with session.begin():
        offer = locked(session, offer_id, data.expected_revision)
        if offer.archived_at is not None:
            raise CareerError(409, "archived")
        version = version_of(offer, locale)
        draft = data.draft.model_dump(mode="json")
        if version and version.draft == draft:
            return info(offer)
        if version is None:
            version = JobTranslation(locale=locale, draft=draft)
            offer.versions.append(version)
        else:
            version.draft = draft
        offer.revision += 1
        offer.updated_at = version.updated_at = func.now()
        # Autosave should not flood the audit journal.
        recent = session.scalar(
            select(AdminAuditEvent.id)
            .where(
                AdminAuditEvent.actor_id == current.info.user.id,
                AdminAuditEvent.target_id == offer.id,
                AdminAuditEvent.action == "job_offer_saved",
                AdminAuditEvent.created_at > func.now() - timedelta(minutes=15),
            )
            .limit(1)
        )
        if recent is None:
            audit(session, current, "job_offer_saved", offer.id)
        session.flush()
        session.refresh(offer)
        return info(offer)


def complete(draft: JobDraft) -> None:
    missing = [
        (field, "required")
        for field in ("title", "slug", "location", "contract", "domain")
        if not getattr(draft, field).strip()
    ]
    for field in ("description", "missions", "skills"):
        blocks = getattr(draft, field)
        if not blocks:
            missing.append((field, "required"))
        for index, block in enumerate(blocks):
            texts = [text.strip() for text in block_texts(block)]
            if not texts or not (all(texts) if block.type == "list" else any(texts)):
                missing.append((f"{field}.{index}", "empty"))
    if missing:
        raise CareerError(422, "offer_incomplete", missing)


def publish(
    session: Session, current: AuthContext, offer_id: UUID, locale: Locale, data: OfferPublish
) -> OfferInfo:
    require_permission(current, "careers")
    try:
        with session.begin():
            offer = locked(session, offer_id, data.expected_revision)
            if offer.archived_at is not None:
                raise CareerError(409, "archived")
            version = version_of(offer, locale)
            if version is None:
                raise CareerError(422, "offer_incomplete", [("title", "required")])
            complete(JobDraft.model_validate(version.draft))
            version.published = dict(version.draft)
            version.published_slug = version.draft["slug"]
            version.published_at = func.now()
            offer.closed_at = None
            offer.revision += 1
            offer.updated_at = func.now()
            audit(session, current, "job_offer_published", offer.id)
            session.flush()
            session.refresh(offer)
            return info(offer)
    except IntegrityError as error:
        raise CareerError(409, "slug_taken") from error


def transition(
    session: Session, current: AuthContext, offer_id: UUID, action: str, data: OfferAction
) -> OfferInfo | None:
    require_permission(current, "careers")
    if action == "delete":
        require_permission(current, "career_deletion")
    with session.begin():
        offer = locked(session, offer_id, data.expected_revision)
        if action in ("restore", "delete") and offer.archived_at is None:
            raise CareerError(409, "not_archived")
        if action in ("close", "archive") and offer.archived_at is not None:
            raise CareerError(409, "archived")
        if action == "delete":
            session.delete(offer)
            audit(session, current, "job_offer_deleted", offer_id)
            return None
        offer.revision += 1
        offer.updated_at = func.now()
        offer.closed_at = func.now() if action == "close" else None
        offer.archived_at = func.now() if action == "archive" else None
        for version in offer.versions:
            version.published = version.published_slug = version.published_at = None
        audit(
            session,
            current,
            {
                "close": "job_offer_closed",
                "archive": "job_offer_archived",
                "restore": "job_offer_restored",
            }[action],
            offer_id,
        )
        session.flush()
        session.refresh(offer)
        return info(offer)


def public_versions():
    return (
        select(JobTranslation)
        .join(JobOffer)
        .where(
            JobOffer.archived_at.is_(None),
            JobOffer.closed_at.is_(None),
            JobTranslation.published.is_not(None),
        )
    )


def public_dto(session: Session, version: JobTranslation, *, draft: bool = False) -> PublicOffer:
    translations = {
        v.locale: v.published_slug
        for v in session.scalars(
            public_versions().where(JobTranslation.offer_id == version.offer_id)
        )
    }
    return PublicOffer(
        id=version.offer_id,
        locale=version.locale,
        published_at=version.published_at,
        translations=translations,
        **(version.draft if draft else version.published),
    )


def preview(session: Session, current: AuthContext, offer_id: UUID, locale: Locale) -> PublicOffer:
    require_permission(current, "careers")
    with session.begin():
        offer = session.get(JobOffer, offer_id)
        version = version_of(offer, locale) if offer else None
        if version is None:
            raise CareerError(404)
        return public_dto(session, version, draft=True)


def public_offer(session: Session, locale: Locale, slug: str) -> PublicOffer:
    with session.begin():
        version = session.scalar(
            public_versions().where(
                JobTranslation.locale == locale, JobTranslation.published_slug == slug
            )
        )
        if version is None:
            raise CareerError(404)
        return public_dto(session, version)


def public_list(session: Session, locale: Locale, page: int) -> PublicOfferPage:
    query = public_versions().where(JobTranslation.locale == locale)
    with session.begin():
        total = session.scalar(select(func.count()).select_from(query.subquery()))
        versions = session.scalars(
            query.order_by(JobTranslation.published_at.desc(), JobTranslation.offer_id.desc())
            .offset((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
        ).all()
        return PublicOfferPage(
            items=[
                PublicOfferCard(
                    id=v.offer_id,
                    **{
                        field: v.published[field]
                        for field in ("title", "slug", "location", "contract", "domain")
                    },
                )
                for v in versions
            ],
            total=total,
            page=page,
            page_size=PAGE_SIZE,
        )


def sitemap(session: Session) -> list[SitemapEntry]:
    with session.begin():
        return [
            SitemapEntry(
                id=v.offer_id, locale=v.locale, slug=v.published_slug, updated_at=v.published_at
            )
            for v in session.scalars(
                public_versions()
                .order_by(JobTranslation.offer_id, JobTranslation.locale)
                .limit(10_000)
            )
        ]


def configuration(
    session: Session, current: AuthContext | None = None, data: CareerConfigWrite | None = None
) -> CareerConfig:
    if current is not None:
        require_permission(current, "careers")
    with session.begin():
        settings = session.get(CareerSettings, 1, with_for_update=data is not None)
        if data is not None:
            if current is None:
                raise CareerError(403)
            if settings.revision != data.expected_revision:
                raise CareerError(409)
            if data.spontaneous_enabled:
                raise CareerError(409, "applications_unavailable")
            if settings.spontaneous_enabled:
                settings.spontaneous_enabled = False
                settings.revision += 1
                audit(session, current, "career_settings_saved", None)
        # The capability is deliberately unavailable in lot 5.1, even after direct DB changes.
        return CareerConfig(revision=settings.revision, spontaneous_enabled=False)
