from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.models import Locale
from app.schemas.editorial import (
    Code,
    Heading,
    Link,
    ListBlock,
    Paragraph,
    Quote,
    Slug,
    StrictModel,
    Table,
    Text,
)

JobBlock = Annotated[
    Paragraph | Heading | ListBlock | Quote | Link | Code | Table, Field(discriminator="type")
]
Label = Annotated[Text, StringConstraints(max_length=180)]
JobStatus = Literal["draft", "published", "changed", "closed", "archived"]


class JobDraft(StrictModel):
    title: Label = ""
    slug: Slug = ""
    location: Label = ""
    contract: Label = ""
    domain: Label = ""
    description: list[JobBlock] = Field(default_factory=list, max_length=80)
    missions: list[JobBlock] = Field(default_factory=list, max_length=80)
    skills: list[JobBlock] = Field(default_factory=list, max_length=80)


class OfferCreate(StrictModel):
    locale: Locale


class Revision(StrictModel):
    expected_revision: int = Field(ge=1)


class OfferSave(Revision):
    draft: JobDraft


class OfferAction(Revision):
    confirmed: Literal[True]


class OfferPublish(Revision):
    approved: Literal[True]


class JobVersion(StrictModel):
    locale: Locale
    status: JobStatus
    draft: JobDraft
    published_at: datetime | None


class OfferInfo(StrictModel):
    id: UUID
    revision: int
    created_at: datetime
    updated_at: datetime
    closed_at: datetime | None
    archived_at: datetime | None
    versions: list[JobVersion]


class OfferSummaryVersion(StrictModel):
    locale: Locale
    status: JobStatus
    title: str
    location: str
    contract: str
    domain: str


class OfferSummary(StrictModel):
    id: UUID
    updated_at: datetime
    versions: list[OfferSummaryVersion]


class OfferPage(StrictModel):
    items: list[OfferSummary]
    total: int
    page: int
    page_size: int


class PublicOffer(JobDraft):
    id: UUID
    locale: Locale
    published_at: datetime | None
    translations: dict[Locale, str]


class PublicOfferCard(StrictModel):
    id: UUID
    title: str
    slug: str
    location: str
    contract: str
    domain: str


class PublicOfferPage(StrictModel):
    items: list[PublicOfferCard]
    total: int
    page: int
    page_size: int


class CareerConfig(StrictModel):
    revision: int
    spontaneous_enabled: bool
    applications_available: Literal[False] = False


class CareerConfigWrite(Revision):
    spontaneous_enabled: bool
