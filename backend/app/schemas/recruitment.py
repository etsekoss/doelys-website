from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.models import ApplicationStatus, Locale
from app.schemas.editorial import StrictModel


class ApplicationSummary(StrictModel):
    id: UUID
    first_name: str
    last_name: str
    email: str
    kind: Literal["offer", "spontaneous"]
    source_offer_id: UUID | None
    offer_title: str
    status: ApplicationStatus
    created_at: datetime


class ApplicationNoteInfo(StrictModel):
    id: UUID
    actor: str | None
    text: str
    created_at: datetime


class StatusEventInfo(StrictModel):
    id: UUID
    actor: str | None
    previous_status: ApplicationStatus | None
    status: ApplicationStatus
    created_at: datetime


class ApplicationDetail(ApplicationSummary):
    revision: int
    updated_at: datetime
    locale: Locale
    phone: str
    cover_letter: str
    linkedin: str
    portfolio: str
    desired_role: str
    document_state: Literal["clean", "deleting"]
    privacy_version: str
    privacy_acknowledged_at: datetime
    notes: list[ApplicationNoteInfo]
    history: list[StatusEventInfo]


class OfferFilter(StrictModel):
    id: UUID
    title: str


class ApplicationPage(StrictModel):
    items: list[ApplicationSummary]
    counts: dict[ApplicationStatus, int]
    offers: list[OfferFilter]
    total: int
    page: int
    page_size: int


class RevisionWrite(StrictModel):
    expected_revision: int = Field(ge=1)


class StatusWrite(RevisionWrite):
    status: ApplicationStatus


class NoteWrite(RevisionWrite):
    text: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=4000, pattern=r"^[^\x00]+$"
        ),
    ]


class EraseWrite(RevisionWrite):
    confirmed: Literal[True]
