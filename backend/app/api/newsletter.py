from functools import cache
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.api.auth import CurrentSession, Database
from app.config import NewsletterSettings
from app.models import CampaignStatus, Locale, SubscriberStatus
from app.schemas.editorial import MediaInfo
from app.schemas.errors import ErrorResponse
from app.schemas.newsletter import (
    Audience,
    CampaignInfo,
    CampaignPage,
    CampaignSave,
    EmailPreview,
    RevisionAction,
    ScheduleAction,
    SubscriberInfo,
    SubscriberPage,
    SubscriptionCreate,
    TestSend,
    TokenAction,
    TokenResult,
)
from app.security import hash_client, require_token
from app.services import campaigns, email_events, newsletter

get_newsletter_settings = cache(NewsletterSettings)
responses = {code: {"model": ErrorResponse} for code in (401, 403, 404, 409, 413, 422, 429, 503)}
public = APIRouter(
    prefix="/v1/newsletter",
    tags=["newsletter"],
    dependencies=[Depends(require_token)],
    responses=responses,
)
private = APIRouter(
    prefix="/v1/admin/newsletter",
    tags=["newsletter administration"],
    dependencies=[Depends(require_token)],
    responses=responses,
)
# A path of this site, without scheme or host, for the images of the back-office preview.
MediaPrefix = Annotated[str | None, Query(pattern=r"^/[A-Za-z0-9/_-]{1,200}$")]


@public.post("/subscriptions", status_code=202)
def subscribe(
    data: SubscriptionCreate, session: Database, client_hash: Annotated[str, Depends(hash_client)]
) -> Response:
    """Always the same answer, so that nobody learns whether an address is subscribed."""
    try:
        newsletter.subscribe(
            session, data, client_hash, get_newsletter_settings().newsletter_signups_per_hour
        )
    except newsletter.TooManySubscriptionsError as error:
        raise HTTPException(429) from error
    return Response(status_code=202)


@public.post("/confirm")
def confirm(data: TokenAction, session: Database) -> TokenResult:
    return TokenResult(status="confirmed" if newsletter.confirm(session, data.token) else "invalid")


@public.post("/unsubscribe")
def unsubscribe(data: TokenAction, session: Database) -> TokenResult:
    done = newsletter.unsubscribe(session, data.token)
    return TokenResult(status="unsubscribed" if done else "invalid")


@public.get("/media/{locale}/{media_id}")
def public_image(locale: Locale, media_id: UUID, session: Database) -> FileResponse:
    return FileResponse(
        campaigns.public_media_path(session, media_id, locale), media_type="image/webp"
    )


@public.post("/events", status_code=204)
async def events(request: Request, session: Database) -> Response:
    """Delivery events of the provider, relayed unchanged by the site with their signature."""
    body = await request.body()
    secret = get_newsletter_settings().resend_webhook_secret
    await run_in_threadpool(
        email_events.receive,
        session,
        secret.get_secret_value() if secret else None,
        {name: request.headers.get(name, "") for name in email_events.HEADERS},
        body,
    )
    return Response(status_code=204)


@private.get("/subscribers")
def subscribers(
    session: Database,
    current: CurrentSession,
    query: Annotated[str, Query(max_length=200)] = "",
    status: SubscriberStatus | None = None,
    locale: Locale | None = None,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
) -> SubscriberPage:
    return newsletter.list_subscribers(
        session, current, query=query, status=status, locale=locale, page=page
    )


@private.post("/subscribers/{subscriber_id}/unsubscribe")
def unsubscribe_subscriber(
    subscriber_id: UUID, session: Database, current: CurrentSession
) -> SubscriberInfo:
    return newsletter.unsubscribe_by_admin(session, current, subscriber_id)


@private.delete(
    "/subscribers/{subscriber_id}",
    status_code=204,
    description="Administrator erasure with a minimal do-not-send entry. "
    "An active retention hold returns 409 retention_hold.",
)
def erase_subscriber(subscriber_id: UUID, session: Database, current: CurrentSession) -> Response:
    newsletter.erase_subscriber(session, current, subscriber_id)
    return Response(status_code=204)


@private.get("/audience")
def audience(session: Database, current: CurrentSession) -> Audience:
    return campaigns.audience(session, current)


@private.get("/media")
def media_list(session: Database, current: CurrentSession) -> list[MediaInfo]:
    return campaigns.list_media(session, current)


@private.get("/media/{media_id}")
def private_image(media_id: UUID, session: Database, current: CurrentSession) -> FileResponse:
    return FileResponse(
        campaigns.private_media_path(session, current, media_id), media_type="image/webp"
    )


@private.get("/campaigns")
def campaign_list(
    session: Database,
    current: CurrentSession,
    status: CampaignStatus | None = None,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
) -> CampaignPage:
    return campaigns.list_campaigns(session, current, status=status, page=page)


@private.post("/campaigns", status_code=201)
def create_campaign(session: Database, current: CurrentSession) -> CampaignInfo:
    return campaigns.create_campaign(session, current)


@private.get("/campaigns/{campaign_id}")
def read_campaign(campaign_id: UUID, session: Database, current: CurrentSession) -> CampaignInfo:
    return campaigns.read_campaign(session, current, campaign_id)


@private.put("/campaigns/{campaign_id}")
def save_campaign(
    campaign_id: UUID, data: CampaignSave, session: Database, current: CurrentSession
) -> CampaignInfo:
    return campaigns.save_campaign(session, current, campaign_id, data)


@private.delete("/campaigns/{campaign_id}", status_code=204)
def delete_campaign(campaign_id: UUID, session: Database, current: CurrentSession) -> Response:
    campaigns.delete_campaign(session, current, campaign_id)
    return Response(status_code=204)


@private.get("/campaigns/{campaign_id}/preview/{locale}")
def preview(
    campaign_id: UUID,
    locale: Locale,
    session: Database,
    current: CurrentSession,
    media: MediaPrefix = None,
) -> EmailPreview:
    return campaigns.preview(session, current, campaign_id, locale, media)


@private.post("/campaigns/{campaign_id}/test", status_code=202)
def send_test(
    campaign_id: UUID, data: TestSend, session: Database, current: CurrentSession
) -> Response:
    campaigns.send_test(session, current, campaign_id, data)
    return Response(status_code=202)


@private.post("/campaigns/{campaign_id}/schedule")
def schedule(
    campaign_id: UUID, data: ScheduleAction, session: Database, current: CurrentSession
) -> CampaignInfo:
    return campaigns.schedule(session, current, campaign_id, data)


@private.post("/campaigns/{campaign_id}/{action}")
def transition(
    campaign_id: UUID,
    action: Literal["unschedule", "pause", "resume", "cancel"],
    data: RevisionAction,
    session: Database,
    current: CurrentSession,
) -> CampaignInfo:
    return campaigns.transition(session, current, campaign_id, action, data)
