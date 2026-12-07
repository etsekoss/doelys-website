from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, EmailStr, Field, StringConstraints

from app.models import CampaignStatus, Locale, SubscriberStatus, SuppressionReason
from app.schemas.editorial import Block, StrictModel, Text

# Version of the consent text shown next to the form. A new wording gets a new version.
ConsentVersion = Literal["2026-12-07"]

Token = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]
# Subjects and preheaders end up in email headers: a single line only.
Line = Annotated[str, StringConstraints(max_length=200, pattern=r"^[^\x00-\x1F\x7F]*$")]


class SubscriptionCreate(StrictModel):
    email: EmailStr
    locale: Locale
    consent: Literal[True]
    consent_version: ConsentVersion
    # Hidden field of the form: only a robot fills it in.
    website: Annotated[Literal[""], Field(exclude=True)] = ""


class TokenAction(StrictModel):
    token: Token


class TokenResult(StrictModel):
    status: Literal["confirmed", "unsubscribed", "invalid"]


class SubscriberInfo(StrictModel):
    id: UUID
    email: str
    locale: Locale
    status: SubscriberStatus
    consent_version: str
    consent_at: datetime
    confirmed_at: datetime | None
    unsubscribed_at: datetime | None
    suppressed_at: datetime | None
    suppression_reason: SuppressionReason | None
    created_at: datetime


class SubscriberCounts(StrictModel):
    pending: int = 0
    active: int = 0
    unsubscribed: int = 0
    suppressed: int = 0
    active_fr: int = 0
    active_en: int = 0


class SubscriberPage(StrictModel):
    items: list[SubscriberInfo]
    total: int
    page: int
    page_size: int
    counts: SubscriberCounts


class CampaignContent(StrictModel):
    subject: Line = ""
    preheader: Line = ""
    blocks: list[Block] = Field(default_factory=list, max_length=250)


class CampaignVersionWrite(StrictModel):
    enabled: bool
    content: CampaignContent


class CampaignSave(StrictModel):
    expected_revision: int = Field(ge=0)
    name: Annotated[Text, StringConstraints(max_length=120)] = ""
    fr: CampaignVersionWrite
    en: CampaignVersionWrite


class CampaignVersionInfo(StrictModel):
    locale: Locale
    enabled: bool
    content: CampaignContent
    frozen: bool


class CampaignStats(StrictModel):
    pending: int = 0
    sent: int = 0
    failed: int = 0
    skipped: int = 0
    cancelled: int = 0
    delivered: int = 0
    bounced: int = 0
    complained: int = 0


class CampaignInfo(StrictModel):
    id: UUID
    name: str
    status: CampaignStatus
    revision: int
    scheduled_at: datetime | None
    launched_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    versions: list[CampaignVersionInfo]
    stats: CampaignStats


class CampaignSummary(StrictModel):
    id: UUID
    name: str
    status: CampaignStatus
    subjects: dict[Locale, str]
    languages: list[Locale]
    scheduled_at: datetime | None
    launched_at: datetime | None
    completed_at: datetime | None
    updated_at: datetime
    stats: CampaignStats


class CampaignPage(StrictModel):
    items: list[CampaignSummary]
    total: int
    page: int
    page_size: int


class Audience(StrictModel):
    fr: int
    en: int


class RevisionAction(StrictModel):
    expected_revision: int = Field(ge=0)


class ScheduleAction(RevisionAction):
    confirmed: Literal[True]
    # Absent: send now.
    at: AwareDatetime | None = None


class TestSend(StrictModel):
    locale: Locale
    address: EmailStr


class EmailPreview(StrictModel):
    subject: str
    preheader: str
    html: str
    text: str
