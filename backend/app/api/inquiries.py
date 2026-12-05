from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.db import get_session
from app.schemas.errors import ErrorResponse
from app.schemas.inquiries import InquiryCreate, InquiryCreated
from app.services.inquiries import submit_inquiry

router = APIRouter(prefix="/v1/inquiries", tags=["inquiries"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": InquiryCreated, "description": "Already received"},
        422: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
)
def create_inquiry(
    data: InquiryCreate, response: Response, session: Annotated[Session, Depends(get_session)]
) -> InquiryCreated:
    inquiry, created = submit_inquiry(session, data)
    if not created:
        response.status_code = status.HTTP_200_OK
    return InquiryCreated(id=inquiry.id)
