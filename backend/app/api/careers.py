from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response

from app.api.auth import CurrentSession, Database
from app.models import Locale
from app.schemas.careers import (
    CareerConfig,
    CareerConfigWrite,
    JobStatus,
    OfferAction,
    OfferCreate,
    OfferInfo,
    OfferPage,
    OfferPublish,
    OfferSave,
    PublicOffer,
    PublicOfferPage,
)
from app.schemas.editorial import SitemapEntry
from app.schemas.errors import ErrorResponse
from app.security import require_token
from app.services import careers as service

responses = {code: {"model": ErrorResponse} for code in (401, 403, 404, 409, 413, 422, 503)}
private = APIRouter(
    prefix="/v1/admin/careers",
    tags=["job offer administration"],
    dependencies=[Depends(require_token)],
    responses=responses,
)
public = APIRouter(
    prefix="/v1/careers",
    tags=["public job offers"],
    dependencies=[Depends(require_token)],
    responses=responses,
)
Page = Annotated[int, Query(ge=1, le=10_000)]


@private.get("/settings")
def settings(session: Database, current: CurrentSession) -> CareerConfig:
    return service.configuration(session, current)


@private.put("/settings")
def update_settings(
    data: CareerConfigWrite, session: Database, current: CurrentSession
) -> CareerConfig:
    return service.configuration(session, current, data)


@private.get("/offers")
def offers(
    session: Database,
    current: CurrentSession,
    q: Annotated[str, Query(max_length=180)] = "",
    status: JobStatus | None = None,
    locale: Locale | None = None,
    domain: Annotated[str, Query(max_length=180)] = "",
    contract: Annotated[str, Query(max_length=180)] = "",
    page: Page = 1,
) -> OfferPage:
    return service.list_offers(
        session,
        current,
        q=q,
        status=status,
        locale=locale,
        domain=domain,
        contract=contract,
        page=page,
    )


@private.post("/offers", status_code=201)
def create(data: OfferCreate, session: Database, current: CurrentSession) -> OfferInfo:
    return service.create(session, current, data.locale)


@private.get("/offers/{offer_id}")
def read(offer_id: UUID, session: Database, current: CurrentSession) -> OfferInfo:
    return service.read(session, current, offer_id)


@private.put("/offers/{offer_id}/{locale}")
def save(
    offer_id: UUID, locale: Locale, data: OfferSave, session: Database, current: CurrentSession
) -> OfferInfo:
    return service.save(session, current, offer_id, locale, data)


@private.post("/offers/{offer_id}/{locale}/publish")
def publish(
    offer_id: UUID, locale: Locale, data: OfferPublish, session: Database, current: CurrentSession
) -> OfferInfo:
    return service.publish(session, current, offer_id, locale, data)


@private.get("/offers/{offer_id}/{locale}/preview")
def preview(
    offer_id: UUID, locale: Locale, session: Database, current: CurrentSession
) -> PublicOffer:
    return service.preview(session, current, offer_id, locale)


@private.post("/offers/{offer_id}/{action}")
def transition(
    offer_id: UUID,
    action: Literal["close", "archive", "restore"],
    data: OfferAction,
    session: Database,
    current: CurrentSession,
) -> OfferInfo:
    return service.transition(session, current, offer_id, action, data)


@private.delete("/offers/{offer_id}", status_code=204)
def remove(
    offer_id: UUID, data: OfferAction, session: Database, current: CurrentSession
) -> Response:
    service.transition(session, current, offer_id, "delete", data)
    return Response(status_code=204)


@public.get("/settings")
def public_settings(session: Database) -> CareerConfig:
    return service.configuration(session)


@public.get("/sitemap")
def sitemap(session: Database) -> list[SitemapEntry]:
    return service.sitemap(session)


@public.get("/{locale}/offers")
def public_list(locale: Locale, session: Database, page: Page = 1) -> PublicOfferPage:
    return service.public_list(session, locale, page)


@public.get("/{locale}/offers/{slug}")
def public_offer(locale: Locale, slug: str, session: Database) -> PublicOffer:
    return service.public_offer(session, locale, slug)
