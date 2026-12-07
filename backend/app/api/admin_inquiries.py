from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.auth import CurrentSession, Database
from app.models import InquiryKind, InquiryStatus
from app.schemas.admin_inquiries import InquiryDetail, InquiryPage, InquiryStatusUpdate
from app.schemas.errors import ErrorResponse
from app.security import require_token
from app.services import admin_inquiries, auth

router = APIRouter(
    prefix="/v1/admin/inquiries",
    tags=["administration inquiries"],
    dependencies=[Depends(require_token)],
    responses={code: {"model": ErrorResponse} for code in (401, 403, 404, 409, 422, 503)},
)


@router.get("")
def list_inquiries(
    session: Database,
    current: CurrentSession,
    page: Annotated[int, Query(ge=1, le=1_000_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
    status: InquiryStatus | None = None,
    kind: InquiryKind | None = None,
) -> InquiryPage:
    try:
        return admin_inquiries.list_inquiries(session, current, page, page_size, status, kind)
    except auth.AuthError as error:
        raise HTTPException(error.status_code) from error


@router.get("/{inquiry_id}")
def read_inquiry(inquiry_id: UUID, session: Database, current: CurrentSession) -> InquiryDetail:
    try:
        return admin_inquiries.read_inquiry(session, current, inquiry_id)
    except (admin_inquiries.InquiryError, auth.AuthError) as error:
        raise HTTPException(error.status_code) from error


@router.patch("/{inquiry_id}/status")
def update_status(
    inquiry_id: UUID, data: InquiryStatusUpdate, session: Database, current: CurrentSession
) -> InquiryDetail:
    try:
        return admin_inquiries.update_status(session, current, inquiry_id, data)
    except (admin_inquiries.InquiryError, auth.AuthError) as error:
        raise HTTPException(error.status_code) from error
