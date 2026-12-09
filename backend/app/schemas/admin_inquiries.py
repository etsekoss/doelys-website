"""Explicit private DTOs: never serialize the network fingerprint or email internals."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.models import InquiryKind, InquiryStatus, Locale


class InquirySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    kind: InquiryKind
    status: InquiryStatus
    locale: Locale
    name: str
    email: str
    created_at: datetime


class InquiryDetail(InquirySummary):
    message: str


class InquiryPage(BaseModel):
    items: list[InquirySummary]
    total: int
    page: int
    page_size: int


class InquiryStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: InquiryStatus
    expected_status: InquiryStatus
