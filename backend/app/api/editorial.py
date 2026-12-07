from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from fastapi.responses import FileResponse

from app.api.auth import CurrentSession, Database
from app.models import Locale
from app.schemas.editorial import (
    Article,
    ArticlePage,
    AuthorInfo,
    AuthorWrite,
    CategoryInfo,
    CategoryWrite,
    FeatureAction,
    MediaInfo,
    PublicationCreate,
    PublicationInfo,
    PublicationPage,
    PublishAction,
    RedirectTarget,
    RevisionAction,
    SaveDraft,
    SitemapEntry,
    Status,
)
from app.schemas.errors import ErrorResponse
from app.security import require_token
from app.services import editorial as service
from app.services import editorial_media as media
from app.services.auth import require_permission

responses = {code: {"model": ErrorResponse} for code in (401, 403, 404, 409, 413, 422, 503)}
private = APIRouter(
    prefix="/v1/admin/editorial",
    tags=["editorial administration"],
    dependencies=[Depends(require_token)],
    responses=responses,
)
public = APIRouter(
    prefix="/v1/editorial",
    tags=["public editorial"],
    dependencies=[Depends(require_token)],
    responses=responses,
)


@private.get("/authors")
def authors(session: Database, current: CurrentSession) -> list[AuthorInfo]:
    return service.catalog(session, current, "authors")


@private.post("/authors", status_code=201)
def create_author(data: AuthorWrite, session: Database, current: CurrentSession) -> AuthorInfo:
    return service.save_catalog(session, current, "authors", data)


@private.put("/authors/{record_id}")
def update_author(
    record_id: UUID, data: AuthorWrite, session: Database, current: CurrentSession
) -> AuthorInfo:
    return service.save_catalog(session, current, "authors", data, record_id)


@private.delete("/authors/{record_id}", status_code=204)
def remove_author(record_id: UUID, session: Database, current: CurrentSession) -> Response:
    service.remove_catalog(session, current, "authors", record_id)
    return Response(status_code=204)


@private.get("/categories")
def categories(session: Database, current: CurrentSession) -> list[CategoryInfo]:
    return service.catalog(session, current, "categories")


@private.post("/categories", status_code=201)
def create_category(
    data: CategoryWrite, session: Database, current: CurrentSession
) -> CategoryInfo:
    return service.save_catalog(session, current, "categories", data)


@private.put("/categories/{record_id}")
def update_category(
    record_id: UUID, data: CategoryWrite, session: Database, current: CurrentSession
) -> CategoryInfo:
    return service.save_catalog(session, current, "categories", data, record_id)


@private.delete("/categories/{record_id}", status_code=204)
def remove_category(record_id: UUID, session: Database, current: CurrentSession) -> Response:
    service.remove_catalog(session, current, "categories", record_id)
    return Response(status_code=204)


@private.get("/publications")
def publications(
    session: Database,
    current: CurrentSession,
    page: Annotated[int, Query(ge=1, le=1_000_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Status | None = None,
    category: UUID | None = None,
    locale: Locale | None = None,
) -> PublicationPage:
    return service.list_publications(
        session, current, page, page_size, q.strip(), status, category, locale
    )


@private.post("/publications", status_code=201)
def create_publication(
    data: PublicationCreate, session: Database, current: CurrentSession
) -> PublicationInfo:
    return service.create_publication(session, current, data.locale)


@private.get("/publications/{publication_id}")
def publication(
    publication_id: UUID, session: Database, current: CurrentSession
) -> PublicationInfo:
    return service.read_publication(session, current, publication_id)


@private.post("/publications/{publication_id}/archive")
def archive(publication_id: UUID, session: Database, current: CurrentSession) -> PublicationInfo:
    return service.archive_publication(session, current, publication_id, archived=True)


@private.post("/publications/{publication_id}/restore")
def restore(publication_id: UUID, session: Database, current: CurrentSession) -> PublicationInfo:
    return service.archive_publication(session, current, publication_id, archived=False)


@private.delete("/publications/{publication_id}", status_code=204)
def remove_publication(
    publication_id: UUID, session: Database, current: CurrentSession
) -> Response:
    service.remove_publication(session, current, publication_id)
    return Response(status_code=204)


@private.put("/publications/{publication_id}/{locale}")
def save_draft(
    publication_id: UUID,
    locale: Locale,
    data: SaveDraft,
    session: Database,
    current: CurrentSession,
) -> PublicationInfo:
    return service.save_draft(session, current, publication_id, locale, data)


@private.post("/publications/{publication_id}/{locale}/publish")
def publish(
    publication_id: UUID,
    locale: Locale,
    data: PublishAction,
    session: Database,
    current: CurrentSession,
) -> PublicationInfo:
    return service.publication_action(
        session, current, publication_id, locale, data.expected_revision, data
    )


@private.post("/publications/{publication_id}/{locale}/withdraw")
def withdraw(
    publication_id: UUID,
    locale: Locale,
    data: RevisionAction,
    session: Database,
    current: CurrentSession,
) -> PublicationInfo:
    return service.publication_action(
        session, current, publication_id, locale, data.expected_revision
    )


@private.post("/publications/{publication_id}/{locale}/feature")
def feature(
    publication_id: UUID,
    locale: Locale,
    data: FeatureAction,
    session: Database,
    current: CurrentSession,
) -> PublicationInfo:
    return service.feature_publication(session, current, publication_id, locale, data.featured)


@private.get("/publications/{publication_id}/{locale}/preview")
def preview(
    publication_id: UUID,
    locale: Locale,
    session: Database,
    current: CurrentSession,
    source: Literal["draft", "published"] = "draft",
) -> Article:
    return service.preview(session, current, publication_id, locale, source)


@private.get("/media")
def media_list(session: Database, current: CurrentSession) -> list[MediaInfo]:
    return media.list_media(session, current)


@private.post("/media", status_code=201)
def upload(
    session: Database,
    current: CurrentSession,
    file: Annotated[UploadFile, File()],
    label: Annotated[str, Form(max_length=120)],
) -> MediaInfo:
    require_permission(current, "media")
    data = file.file.read(media.MAX_IMAGE_BYTES + 1)
    file.file.close()
    return media.upload_media(session, current, data, label)


@private.get("/media/{media_id}")
def private_image(media_id: UUID, session: Database, current: CurrentSession) -> FileResponse:
    return FileResponse(
        media.media_path(session, media_id, current=current),
        media_type="image/webp",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@private.delete("/media/{media_id}", status_code=204)
def remove_image(media_id: UUID, session: Database, current: CurrentSession) -> Response:
    media.remove_media(session, current, media_id)
    return Response(status_code=204)


@public.get("/publications/{locale}")
def public_list(
    locale: Locale,
    session: Database,
    page: Annotated[int, Query(ge=1, le=1_000_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=24)] = 12,
    q: Annotated[str, Query(max_length=120)] = "",
    category: UUID | None = None,
    exclude: UUID | None = None,
) -> ArticlePage:
    return service.public_list(session, locale, page, page_size, q.strip(), category, exclude)


@public.get("/sitemap")
def public_sitemap(session: Database) -> list[SitemapEntry]:
    return service.public_sitemap(session)


@public.get("/redirects/{locale}/{slug}")
def public_redirect(locale: Locale, slug: str, session: Database) -> RedirectTarget:
    return service.public_redirect(session, locale, slug)


@public.get("/publications/{locale}/{slug}")
def public_detail(locale: Locale, slug: str, session: Database) -> Article:
    return service.public_article(session, locale, slug)


@public.get("/media/{locale}/{media_id}")
def public_image(locale: Locale, media_id: UUID, session: Database) -> FileResponse:
    return FileResponse(
        media.media_path(session, media_id, locale=locale),
        media_type="image/webp",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
