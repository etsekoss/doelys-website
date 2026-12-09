from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response

from app.api.auth import CurrentSession, Database
from app.models import ApplicationStatus
from app.schemas.errors import ErrorResponse
from app.schemas.recruitment import (
    ApplicationDetail,
    ApplicationPage,
    EraseWrite,
    NoteWrite,
    StatusWrite,
)
from app.security import require_token
from app.services import recruitment as service

router = APIRouter(
    prefix="/v1/admin/careers/applications",
    tags=["recruitment administration"],
    dependencies=[Depends(require_token)],
    responses={code: {"model": ErrorResponse} for code in (401, 403, 404, 409, 413, 422, 503)},
)


@router.get("")
def applications(
    session: Database,
    current: CurrentSession,
    q: Annotated[str, Query(max_length=180)] = "",
    status: ApplicationStatus | None = None,
    offer_id: UUID | None = None,
    kind: Literal["offer", "spontaneous"] | None = None,
    page: Annotated[int, Query(ge=1, le=10000)] = 1,
) -> ApplicationPage:
    return service.list_applications(
        session, current, q=q, status=status, offer_id=offer_id, kind=kind, page=page
    )


@router.get("/{application_id}")
def read(application_id: UUID, session: Database, current: CurrentSession) -> ApplicationDetail:
    return service.read(session, current, application_id)


@router.put("/{application_id}/status")
def status(
    application_id: UUID, data: StatusWrite, session: Database, current: CurrentSession
) -> ApplicationDetail:
    return service.change(session, current, application_id, data)


@router.post("/{application_id}/notes", status_code=201)
def note(
    application_id: UUID, data: NoteWrite, session: Database, current: CurrentSession
) -> ApplicationDetail:
    return service.change(session, current, application_id, data)


@router.delete(
    "/{application_id}",
    status_code=204,
    description="Confirmed administrator erasure. "
    "An active retention hold returns 409 retention_hold.",
)
def remove(
    application_id: UUID, data: EraseWrite, session: Database, current: CurrentSession
) -> Response:
    service.remove(session, current, application_id, data.expected_revision)
    return Response(status_code=204)
