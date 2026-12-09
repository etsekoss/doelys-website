from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.db import get_session
from app.schemas.errors import ErrorResponse
from app.schemas.inquiries import InquiryCreate, InquiryCreated
from app.security import get_settings, hash_client, require_token
from app.services.inquiries import TooManyInquiriesError, submit_inquiry

router = APIRouter(
    prefix="/v1/inquiries", tags=["inquiries"], dependencies=[Depends(require_token)]
)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    description="The per-recipient hourly limit ignores email letter case. "
    "Stored addresses and replay matching are unchanged.",
    responses={
        200: {"model": InquiryCreated, "description": "Already received"},
        401: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
)
def create_inquiry(
    data: InquiryCreate,
    response: Response,
    session: Annotated[Session, Depends(get_session)],
    client_hash: Annotated[str, Depends(hash_client)],
) -> InquiryCreated:
    try:
        inquiry, created = submit_inquiry(
            session, data, client_hash, get_settings().max_inquiries_per_hour
        )
    except TooManyInquiriesError as error:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS) from error
    if not created:
        response.status_code = status.HTTP_200_OK
    return InquiryCreated(id=inquiry.id)
