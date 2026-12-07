"""Editorial drafts and immutable publication snapshots. No default public content."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    AdminAuditEvent,
    EditorialAuthor,
    EditorialCategory,
    EditorialMedia,
    Locale,
    Publication,
    PublicationRedirect,
    PublicationTranslation,
)
from app.schemas.editorial import (
    Article,
    ArticleCard,
    ArticlePage,
    AuthorInfo,
    AuthorWrite,
    CategoryInfo,
    CategoryWrite,
    Draft,
    PublicationInfo,
    PublicationPage,
    PublicationSummary,
    PublishAction,
    RedirectInfo,
    RedirectTarget,
    SaveDraft,
    SitemapEntry,
    Status,
    TranslationInfo,
    TranslationSummary,
    block_texts,
)
from app.services.auth import AuthContext, require_permission

# Advisory locks: one per language for slugs and featuring, one for references between records.
LANGUAGE_LOCKS = {"fr": 30, "en": 31}
REFERENCE_LOCK = 32
# Autosave writes often: one draft audit event per actor and publication in this window.
DRAFT_AUDIT_WINDOW = timedelta(minutes=15)


class EditorialError(Exception):
    def __init__(
        self, status_code: int, code: str | None = None, fields: list[tuple[str, str]] | None = None
    ) -> None:
        self.status_code = status_code
        self.code = code
        self.fields = fields or []
        super().__init__("Editorial operation refused")


def now() -> datetime:
    return datetime.now(UTC)


def audit(session: Session, current: AuthContext, action: str, target: UUID) -> None:
    session.add(AdminAuditEvent(actor_id=current.info.user.id, action=action, target_id=target))


def lock(session: Session, key: int) -> None:
    session.execute(select(func.pg_advisory_xact_lock(key)))


def references(session: Session, kind: str) -> dict[str, set[UUID]]:
    """Publications that use each author or category, in a draft or a published version."""
    field = "author_id" if kind == "authors" else "category_id"
    snapshot_key = "author" if kind == "authors" else "category"
    rows = session.execute(
        select(
            PublicationTranslation.publication_id,
            PublicationTranslation.draft[field].astext,
            PublicationTranslation.published[snapshot_key]["id"].astext,
        )
    )
    usage: dict[str, set[UUID]] = {}
    for publication_id, draft_id, published_id in rows:
        for value in {draft_id, published_id} - {None}:
            usage.setdefault(value, set()).add(publication_id)
    return usage


def catalog(session: Session, current: AuthContext, kind: str) -> list:
    require_permission(current, "publications")
    model, schema = (
        (EditorialAuthor, AuthorInfo) if kind == "authors" else (EditorialCategory, CategoryInfo)
    )
    with session.begin():
        usage = references(session, kind)
        rows = session.scalars(select(model).order_by(model.id).limit(1000))
        return [
            schema.model_validate(row).model_copy(update={"usage": len(usage.get(str(row.id), ()))})
            for row in rows
        ]


def save_catalog(
    session: Session,
    current: AuthContext,
    kind: str,
    data: AuthorWrite | CategoryWrite,
    record_id: UUID | None = None,
) -> AuthorInfo | CategoryInfo:
    require_permission(current, "publications")
    model, schema = (
        (EditorialAuthor, AuthorInfo) if kind == "authors" else (EditorialCategory, CategoryInfo)
    )
    try:
        with session.begin():
            if record_id is None:
                if data.expected_revision != 0:
                    raise EditorialError(409)
                record = model(**data.model_dump(exclude={"expected_revision"}), revision=1)
                session.add(record)
            else:
                record = session.scalar(
                    select(model).where(model.id == record_id).with_for_update()
                )
                if record is None:
                    raise EditorialError(404)
                if record.revision != data.expected_revision:
                    raise EditorialError(409)
                for key, value in data.model_dump(exclude={"expected_revision"}).items():
                    setattr(record, key, value)
                record.revision += 1
            session.flush()
            audit(session, current, f"editorial_{kind}_saved", record.id)
            usage = len(references(session, kind).get(str(record.id), ()))
            return schema.model_validate(record).model_copy(update={"usage": usage})
    except IntegrityError as error:
        raise EditorialError(409) from error


def remove_catalog(session: Session, current: AuthContext, kind: str, record_id: UUID) -> None:
    """Delete an author or category that no draft or published version uses."""
    require_permission(current, "publications")
    model = EditorialAuthor if kind == "authors" else EditorialCategory
    with session.begin():
        # The reference lock also serializes draft saves, so no new use can appear meanwhile.
        lock(session, REFERENCE_LOCK)
        if session.get(model, record_id) is None:
            raise EditorialError(404)
        if references(session, kind).get(str(record_id)):
            raise EditorialError(409, "in_use")
        session.execute(delete(model).where(model.id == record_id))
        audit(session, current, f"editorial_{kind}_deleted", record_id)


def status_of(publication: Publication, row: PublicationTranslation) -> Status:
    if publication.archived_at is not None:
        return "archived"
    if row.published is None:
        return "draft"
    return "published" if row.published_revision == row.revision else "changed"


def get_info(session: Session, publication: Publication) -> PublicationInfo:
    rows = session.scalars(
        select(PublicationTranslation)
        .where(PublicationTranslation.publication_id == publication.id)
        .order_by(PublicationTranslation.locale)
    )
    redirects = session.scalars(
        select(PublicationRedirect)
        .where(PublicationRedirect.publication_id == publication.id)
        .order_by(PublicationRedirect.locale, PublicationRedirect.slug)
    )
    return PublicationInfo(
        id=publication.id,
        created_at=publication.created_at,
        archived_at=publication.archived_at,
        translations=[
            TranslationInfo(
                locale=row.locale,
                revision=row.revision,
                status=status_of(publication, row),
                draft=row.draft,
                published_slug=row.published_slug,
                published_at=row.published_at,
                updated_at=row.updated_at,
                featured=row.featured,
            )
            for row in rows
        ],
        redirects=[RedirectInfo(locale=row.locale, slug=row.slug) for row in redirects],
    )


def create_publication(session: Session, current: AuthContext, locale: Locale) -> PublicationInfo:
    require_permission(current, "publications")
    with session.begin():
        publication = Publication()
        session.add(publication)
        session.flush()
        session.add(
            PublicationTranslation(
                publication_id=publication.id,
                locale=locale,
                draft=Draft().model_dump(mode="json"),
                revision=1,
            )
        )
        session.flush()
        audit(session, current, "publication_created", publication.id)
        return get_info(session, publication)


def read_publication(
    session: Session, current: AuthContext, publication_id: UUID
) -> PublicationInfo:
    require_permission(current, "publications")
    with session.begin():
        publication = session.get(Publication, publication_id)
        if publication is None:
            raise EditorialError(404)
        return get_info(session, publication)


def status_filter(status: Status):
    """SQL condition equivalent to status_of, for a translation joined to its publication."""
    if status == "archived":
        return [Publication.archived_at.is_not(None)]
    conditions = [Publication.archived_at.is_(None)]
    if status == "draft":
        conditions.append(PublicationTranslation.published.is_(None))
    elif status == "published":
        conditions += [
            PublicationTranslation.published.is_not(None),
            PublicationTranslation.published_revision == PublicationTranslation.revision,
        ]
    else:
        conditions += [
            PublicationTranslation.published.is_not(None),
            or_(
                PublicationTranslation.published_revision.is_(None),
                PublicationTranslation.published_revision != PublicationTranslation.revision,
            ),
        ]
    return conditions


def list_publications(
    session: Session,
    current: AuthContext,
    page: int,
    size: int,
    q: str = "",
    status: Status | None = None,
    category: UUID | None = None,
    locale: Locale | None = None,
) -> PublicationPage:
    require_permission(current, "publications")
    conditions = [PublicationTranslation.publication_id == Publication.id]
    if status is None:
        conditions.append(Publication.archived_at.is_(None))
    else:
        conditions += status_filter(status)
    if q:
        conditions.append(
            PublicationTranslation.draft["title"].astext.icontains(q, autoescape=True)
        )
    if category:
        conditions.append(PublicationTranslation.draft["category_id"].astext == str(category))
    if locale:
        conditions.append(PublicationTranslation.locale == locale)
    # A publication matches when one of its translations meets every condition.
    matching = select(PublicationTranslation.publication_id).where(*conditions)
    updated = (
        select(
            PublicationTranslation.publication_id,
            func.max(PublicationTranslation.updated_at).label("updated_at"),
        )
        .group_by(PublicationTranslation.publication_id)
        .subquery()
    )
    with session.begin():
        total = session.scalar(
            select(func.count()).select_from(Publication).where(Publication.id.in_(matching))
        )
        publications = list(
            session.scalars(
                select(Publication)
                .join(updated, updated.c.publication_id == Publication.id)
                .where(Publication.id.in_(matching))
                .order_by(updated.c.updated_at.desc(), Publication.id.desc())
                .offset((page - 1) * size)
                .limit(size)
            )
        )
        ids = [row.id for row in publications]
        translations = (
            list(
                session.scalars(
                    select(PublicationTranslation)
                    .where(PublicationTranslation.publication_id.in_(ids))
                    .order_by(PublicationTranslation.locale)
                )
            )
            if ids
            else []
        )
        redirects = (
            dict(
                session.execute(
                    select(PublicationRedirect.publication_id, func.count())
                    .where(PublicationRedirect.publication_id.in_(ids))
                    .group_by(PublicationRedirect.publication_id)
                ).all()
            )
            if ids
            else {}
        )
        items = [
            PublicationSummary(
                id=publication.id,
                created_at=publication.created_at,
                archived_at=publication.archived_at,
                redirects=redirects.get(publication.id, 0),
                translations=[
                    TranslationSummary(
                        locale=row.locale,
                        title=row.draft.get("title", ""),
                        revision=row.revision,
                        status=status_of(publication, row),
                        category_id=row.draft.get("category_id"),
                        published_slug=row.published_slug,
                        published_at=row.published_at,
                        updated_at=row.updated_at,
                        featured=row.featured,
                    )
                    for row in translations
                    if row.publication_id == publication.id
                ],
            )
            for publication in publications
        ]
        return PublicationPage(items=items, total=total, page=page, page_size=size)


def locked_publication(session: Session, publication_id: UUID) -> Publication:
    publication = session.scalar(
        select(Publication).where(Publication.id == publication_id).with_for_update()
    )
    if publication is None:
        raise EditorialError(404)
    return publication


def recently_audited(session: Session, current: AuthContext, action: str, target: UUID) -> bool:
    return (
        session.scalar(
            select(AdminAuditEvent.id)
            .where(
                AdminAuditEvent.actor_id == current.info.user.id,
                AdminAuditEvent.action == action,
                AdminAuditEvent.target_id == target,
                AdminAuditEvent.created_at > now() - DRAFT_AUDIT_WINDOW,
            )
            .limit(1)
        )
        is not None
    )


def save_draft(
    session: Session, current: AuthContext, publication_id: UUID, locale: Locale, data: SaveDraft
) -> PublicationInfo:
    require_permission(current, "publications")
    with session.begin():
        publication = locked_publication(session, publication_id)
        lock(session, REFERENCE_LOCK)
        if publication.archived_at is not None:
            raise EditorialError(409, "archived")
        row = session.scalar(
            select(PublicationTranslation).where(
                PublicationTranslation.publication_id == publication_id,
                PublicationTranslation.locale == locale,
            )
        )
        if row is None:
            if data.expected_revision != 0:
                raise EditorialError(409)
            row = PublicationTranslation(publication_id=publication_id, locale=locale, revision=0)
            session.add(row)
        elif row.revision != data.expected_revision:
            raise EditorialError(409)
        draft = data.draft.model_dump(mode="json")
        # An unchanged autosave keeps the revision, so it never marks a publication as modified.
        if row.revision and row.draft == draft:
            return get_info(session, publication)
        row.draft = draft
        row.revision += 1
        row.updated_at = now()
        session.flush()
        if not recently_audited(session, current, "publication_draft_saved", publication.id):
            audit(session, current, "publication_draft_saved", publication.id)
        return get_info(session, publication)


def snapshot(session: Session, row: PublicationTranslation, *, complete: bool) -> dict:
    draft = Draft.model_validate(row.draft)
    author = session.get(EditorialAuthor, draft.author_id) if draft.author_id else None
    category = session.get(EditorialCategory, draft.category_id) if draft.category_id else None
    media_ids = {block.media_id for block in draft.blocks if block.type == "image"}
    if draft.cover_media_id:
        media_ids.add(draft.cover_media_id)
    images = (
        list(session.scalars(select(EditorialMedia).where(EditorialMedia.id.in_(media_ids))))
        if media_ids
        else []
    )
    found = {image.id for image in images}
    category_name = getattr(category, f"name_{row.locale}", "") if category else ""
    category_slug = getattr(category, f"slug_{row.locale}", "") if category else ""
    if complete:
        missing = [
            (field, code)
            for field, code, failed in [
                ("title", "required", not draft.title.strip()),
                ("slug", "required", not draft.slug),
                ("description", "required", not draft.description.strip()),
                ("author_id", "required", not author),
                ("category_id", "required", not category),
                ("category_id", "untranslated", category and not (category_name and category_slug)),
                ("cover_media_id", "required", draft.cover_media_id not in found),
                ("cover_alt", "required", not draft.cover_alt.strip()),
                ("blocks", "required", not draft.blocks),
            ]
            if failed
        ]
        for index, block in enumerate(draft.blocks):
            if block.type == "image":
                if block.media_id not in found:
                    missing.append((f"blocks.{index}.media_id", "required"))
                if not block.alt.strip():
                    missing.append((f"blocks.{index}.alt", "required"))
            else:
                texts = [text.strip() for text in block_texts(block)]
                # Lists need every item; other blocks, including tables, need some text.
                if not (all(texts) if block.type == "list" else any(texts)) or not texts:
                    missing.append((f"blocks.{index}", "empty"))
        if missing:
            raise EditorialError(422, "publication_incomplete", missing)
    public_images = [
        {"id": str(image.id), "width": image.width, "height": image.height} for image in images
    ]
    search_parts = [draft.title, draft.description]
    for block in draft.blocks:
        search_parts.extend(block_texts(block))
    return {
        "id": str(row.publication_id),
        "locale": row.locale,
        "title": draft.title,
        "slug": draft.slug,
        "description": draft.description,
        "seo_title": draft.seo_title,
        "seo_description": draft.seo_description,
        "author": {
            "id": str(author.id),
            "name": author.name,
            "bio": getattr(author, f"bio_{row.locale}"),
            "kind": author.kind,
        }
        if author
        else None,
        "category": {"id": str(category.id), "name": category_name, "slug": category_slug}
        if category and category_name
        else None,
        "cover": next(
            (image for image in public_images if image["id"] == str(draft.cover_media_id)), None
        ),
        "cover_alt": draft.cover_alt,
        "blocks": [block.model_dump(mode="json") for block in draft.blocks],
        "images": public_images,
        "media_ids": sorted(str(media_id) for media_id in media_ids),
        "search_text": "\n".join(search_parts),
        "updated_at": now().isoformat(),
    }


def translation_row(session: Session, publication_id: UUID, locale: Locale):
    row = session.scalar(
        select(PublicationTranslation).where(
            PublicationTranslation.publication_id == publication_id,
            PublicationTranslation.locale == locale,
        )
    )
    if row is None:
        raise EditorialError(404)
    return row


def unfeature_others(session: Session, locale: Locale) -> None:
    session.execute(
        update(PublicationTranslation)
        .where(PublicationTranslation.locale == locale, PublicationTranslation.featured.is_(True))
        .values(featured=False)
    )


def publication_action(
    session: Session,
    current: AuthContext,
    publication_id: UUID,
    locale: Locale,
    revision: int,
    publish: PublishAction | None = None,
) -> PublicationInfo:
    require_permission(current, "publications")
    try:
        with session.begin():
            # Fixed language locks serialize featured selection and slug allocation.
            lock(session, LANGUAGE_LOCKS[locale])
            publication = locked_publication(session, publication_id)
            row = translation_row(session, publication_id, locale)
            if publication.archived_at is not None:
                raise EditorialError(409, "archived")
            if row.revision != revision:
                raise EditorialError(409)
            if publish is None:
                row.published = None
                row.published_slug = None
                row.published_at = None
                row.published_revision = None
                row.featured = False
            else:
                lock(session, REFERENCE_LOCK)
                payload = snapshot(session, row, complete=True)
                slug = payload["slug"]
                taken = session.scalar(
                    select(PublicationTranslation.id).where(
                        PublicationTranslation.locale == locale,
                        PublicationTranslation.published_slug == slug,
                        PublicationTranslation.publication_id != publication_id,
                    )
                )
                if taken is not None:
                    raise EditorialError(409, "slug_taken", [("slug", "taken")])
                if row.published_slug and row.published_slug != slug:
                    # The former address keeps leading readers to this publication.
                    session.execute(
                        insert(PublicationRedirect)
                        .values(
                            locale=locale, slug=row.published_slug, publication_id=publication_id
                        )
                        .on_conflict_do_update(
                            index_elements=["locale", "slug"],
                            set_={"publication_id": publication_id, "created_at": now()},
                        )
                    )
                # A live address always wins over a redirect.
                session.execute(
                    delete(PublicationRedirect).where(
                        PublicationRedirect.locale == locale, PublicationRedirect.slug == slug
                    )
                )
                if publish.featured:
                    unfeature_others(session, locale)
                row.published = payload
                row.published_slug = slug
                row.published_at = row.published_at or now()
                row.featured = publish.featured
            row.revision += 1
            if publish is not None:
                row.published_revision = row.revision
            row.updated_at = now()
            session.flush()
            audit(
                session,
                current,
                "publication_published" if publish else "publication_withdrawn",
                publication_id,
            )
            return get_info(session, publication)
    except IntegrityError as error:
        raise EditorialError(409) from error


def feature_publication(
    session: Session, current: AuthContext, publication_id: UUID, locale: Locale, featured: bool
) -> PublicationInfo:
    """Feature or unfeature a published version without changing its draft or snapshot."""
    require_permission(current, "publications")
    with session.begin():
        lock(session, LANGUAGE_LOCKS[locale])
        publication = locked_publication(session, publication_id)
        row = translation_row(session, publication_id, locale)
        if publication.archived_at is not None:
            raise EditorialError(409, "archived")
        if row.published is None:
            raise EditorialError(409, "not_published")
        if featured:
            unfeature_others(session, locale)
        row.featured = featured
        session.flush()
        audit(
            session,
            current,
            "publication_featured" if featured else "publication_unfeatured",
            publication_id,
        )
        return get_info(session, publication)


def archive_publication(
    session: Session, current: AuthContext, publication_id: UUID, archived: bool
) -> PublicationInfo:
    """Archiving withdraws every public version; restoring returns the drafts to editing."""
    require_permission(current, "publications")
    with session.begin():
        publication = locked_publication(session, publication_id)
        lock(session, REFERENCE_LOCK)
        if archived and publication.archived_at is None:
            for row in session.scalars(
                select(PublicationTranslation).where(
                    PublicationTranslation.publication_id == publication_id
                )
            ):
                row.published = None
                row.published_slug = None
                row.published_at = None
                row.published_revision = None
                row.featured = False
            publication.archived_at = now()
            audit(session, current, "publication_archived", publication_id)
        elif not archived and publication.archived_at is not None:
            publication.archived_at = None
            audit(session, current, "publication_restored", publication_id)
        session.flush()
        return get_info(session, publication)


def remove_publication(session: Session, current: AuthContext, publication_id: UUID) -> None:
    """Permanently delete an archived publication; its media stay in the library."""
    # Editors may archive; only administrators hold the permanent deletion permission.
    require_permission(current, "publications")
    require_permission(current, "publication_deletion")
    with session.begin():
        publication = locked_publication(session, publication_id)
        lock(session, REFERENCE_LOCK)
        if publication.archived_at is None:
            raise EditorialError(409, "not_archived")
        # Translations and redirects are removed by their foreign key cascades.
        session.execute(delete(Publication).where(Publication.id == publication_id))
        audit(session, current, "publication_deleted", publication_id)


def article_dto(session: Session, row: PublicationTranslation, payload: dict) -> Article:
    translations = dict(
        session.execute(
            select(PublicationTranslation.locale, PublicationTranslation.published_slug).where(
                PublicationTranslation.publication_id == row.publication_id,
                PublicationTranslation.published.is_not(None),
            )
        ).all()
    )
    values = {
        key: value
        for key, value in payload.items()
        if key in Article.model_fields and key != "updated_at"
    }
    return Article(
        **values,
        published_at=row.published_at,
        updated_at=payload.get("updated_at", row.updated_at),
        featured=row.featured,
        translations=translations,
    )


def preview(
    session: Session, current: AuthContext, publication_id: UUID, locale: Locale, source: str
) -> Article:
    require_permission(current, "publications")
    with session.begin():
        row = session.scalar(
            select(PublicationTranslation).where(
                PublicationTranslation.publication_id == publication_id,
                PublicationTranslation.locale == locale,
            )
        )
        if row is None or (source == "published" and row.published is None):
            raise EditorialError(404)
        return article_dto(
            session,
            row,
            row.published if source == "published" else snapshot(session, row, complete=False),
        )


def public_article(session: Session, locale: Locale, slug: str) -> Article:
    with session.begin():
        row = session.scalar(
            select(PublicationTranslation).where(
                PublicationTranslation.locale == locale,
                PublicationTranslation.published_slug == slug,
                PublicationTranslation.published.is_not(None),
            )
        )
        if row is None:
            raise EditorialError(404)
        return article_dto(session, row, row.published)


def public_redirect(session: Session, locale: Locale, slug: str) -> RedirectTarget:
    """Current address of a published translation reached through one of its former addresses."""
    with session.begin():
        current = session.scalar(
            select(PublicationTranslation.published_slug)
            .join(
                PublicationRedirect,
                PublicationRedirect.publication_id == PublicationTranslation.publication_id,
            )
            .where(
                PublicationRedirect.locale == locale,
                PublicationRedirect.slug == slug,
                PublicationTranslation.locale == locale,
                PublicationTranslation.published.is_not(None),
            )
        )
        if not current or current == slug:
            raise EditorialError(404)
        return RedirectTarget(slug=current)


def public_list(
    session: Session,
    locale: Locale,
    page: int,
    size: int,
    q: str = "",
    category: UUID | None = None,
    exclude: UUID | None = None,
) -> ArticlePage:
    with session.begin():
        base = [
            PublicationTranslation.locale == locale,
            PublicationTranslation.published.is_not(None),
        ]
        categories = {}
        for payload in session.scalars(select(PublicationTranslation.published).where(*base)):
            categories[payload["category"]["id"]] = payload["category"]
        filters = list(base)
        if q:
            filters.append(
                PublicationTranslation.published["search_text"].astext.icontains(q, autoescape=True)
            )
        if category:
            filters.append(
                PublicationTranslation.published["category"]["id"].astext == str(category)
            )
        if exclude:
            filters.append(PublicationTranslation.publication_id != exclude)
        total = session.scalar(
            select(func.count()).select_from(PublicationTranslation).where(*filters)
        )
        rows = session.scalars(
            select(PublicationTranslation)
            .where(*filters)
            .order_by(
                PublicationTranslation.featured.desc(),
                PublicationTranslation.published_at.desc(),
                PublicationTranslation.id.desc(),
            )
            .offset((page - 1) * size)
            .limit(size)
        )
        items = []
        for row in rows:
            values = {
                key: value
                for key, value in row.published.items()
                if key in ArticleCard.model_fields
            }
            items.append(
                ArticleCard(**values, published_at=row.published_at, featured=row.featured)
            )
        return ArticlePage(
            items=items,
            total=total,
            page=page,
            page_size=size,
            categories=sorted(categories.values(), key=lambda value: value["name"]),
        )


SITEMAP_LIMIT = 10_000


def public_sitemap(session: Session) -> list[SitemapEntry]:
    """Addresses of published translations only, ordered for stable sitemap output."""
    with session.begin():
        rows = session.execute(
            select(
                PublicationTranslation.publication_id,
                PublicationTranslation.locale,
                PublicationTranslation.published_slug,
                PublicationTranslation.published["updated_at"].astext,
                PublicationTranslation.updated_at,
            )
            .where(
                PublicationTranslation.published.is_not(None),
                PublicationTranslation.published_slug.is_not(None),
            )
            .order_by(
                PublicationTranslation.published_at.desc(),
                PublicationTranslation.publication_id,
                PublicationTranslation.locale,
            )
            .limit(SITEMAP_LIMIT)
        )
        return [
            SitemapEntry(
                id=publication_id,
                locale=locale,
                slug=slug,
                updated_at=published_update or updated_at,
            )
            for publication_id, locale, slug, published_update, updated_at in rows
        ]
