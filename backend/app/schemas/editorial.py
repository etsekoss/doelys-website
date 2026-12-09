"""Validated editorial documents, with incomplete drafts and explicit public DTOs."""

from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models import AuthorKind, Locale

Text = Annotated[str, StringConstraints(pattern=r"^[^\x00]*$")]
Slug = Annotated[str, StringConstraints(max_length=100, pattern=r"^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$")]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


def safe_url(value: str) -> str:
    """Accept absolute web addresses without credentials and local paths only."""
    if value != value.strip() or any(ord(char) < 33 for char in value) or "\\" in value:
        raise ValueError("Invalid link")
    parsed = urlsplit(value)
    if value.startswith("/") and not value.startswith("//"):
        return value
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
    ):
        raise ValueError("Invalid link")
    return value


SafeUrl = Annotated[Text, StringConstraints(max_length=2000), AfterValidator(safe_url)]


class TextRun(StrictModel):
    """A run of plain text with optional inline formatting; never interpreted as HTML."""

    text: Text = Field(min_length=1, max_length=6000)
    bold: StrictBool = False
    italic: StrictBool = False
    code: StrictBool = False
    href: SafeUrl | None = None


RichText = Annotated[list[TextRun], Field(max_length=400)]


def plain_text(runs: list[TextRun]) -> str:
    return "".join(run.text for run in runs)


def legacy_runs(value: object) -> object:
    """Lot 3 stored plain strings: read them as a single unformatted run."""
    if isinstance(value, str):
        return [{"text": value}] if value else []
    return value


def limited(maximum: int):
    def check(runs: list[TextRun]) -> list[TextRun]:
        if len(plain_text(runs)) > maximum:
            raise ValueError("Text too long")
        return runs

    return check


class Paragraph(StrictModel):
    type: Literal["paragraph"]
    content: RichText = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def legacy(cls, data: object) -> object:
        if isinstance(data, dict) and "text" in data and "content" not in data:
            data = {key: value for key, value in data.items() if key != "text"} | {
                "content": legacy_runs(data["text"])
            }
        return data

    @field_validator("content")
    @classmethod
    def limit(cls, runs: list[TextRun]) -> list[TextRun]:
        return limited(6000)(runs)


class Heading(StrictModel):
    type: Literal["heading"]
    level: Literal[2, 3] = 2
    text: Text = Field(max_length=300)


class ListBlock(StrictModel):
    type: Literal["list"]
    items: list[RichText] = Field(max_length=100)
    ordered: bool = False

    @field_validator("items", mode="before")
    @classmethod
    def legacy(cls, value: object) -> object:
        return [legacy_runs(item) for item in value] if isinstance(value, list) else value

    @field_validator("items")
    @classmethod
    def limit(cls, items: list[list[TextRun]]) -> list[list[TextRun]]:
        for item in items:
            limited(2000)(item)
        return items


class Quote(StrictModel):
    type: Literal["quote"]
    content: RichText = Field(default_factory=list)
    attribution: Text = Field(default="", max_length=200)

    @model_validator(mode="before")
    @classmethod
    def legacy(cls, data: object) -> object:
        if isinstance(data, dict) and "text" in data and "content" not in data:
            data = {key: value for key, value in data.items() if key != "text"} | {
                "content": legacy_runs(data["text"])
            }
        return data

    @field_validator("content")
    @classmethod
    def limit(cls, runs: list[TextRun]) -> list[TextRun]:
        return limited(6000)(runs)


class Link(StrictModel):
    """Lot 3 standalone link, still rendered; the editor turns it into a linked paragraph."""

    type: Literal["link"]
    text: Text = Field(max_length=300)
    url: SafeUrl


class ImageBlock(StrictModel):
    type: Literal["image"]
    media_id: UUID
    alt: Text = Field(max_length=300)
    caption: Text = Field(default="", max_length=600)


class Code(StrictModel):
    type: Literal["code"]
    code: Text = Field(max_length=20000)
    language: Annotated[str, StringConstraints(max_length=30, pattern=r"^[a-zA-Z0-9+#._-]*$")] = ""


class Table(StrictModel):
    """Rectangular table without merged cells; the first row may be a header row."""

    type: Literal["table"]
    caption: Text = Field(default="", max_length=300)
    header_row: StrictBool = True
    rows: list[Annotated[list[RichText], Field(min_length=1, max_length=8)]] = Field(
        min_length=1, max_length=30
    )

    @field_validator("rows")
    @classmethod
    def rectangular(cls, rows: list[list[list[TextRun]]]) -> list[list[list[TextRun]]]:
        if len({len(row) for row in rows}) != 1:
            raise ValueError("Rows must have the same number of cells")
        for row in rows:
            for cell in row:
                limited(1000)(cell)
        return rows


Block = Annotated[
    Paragraph | Heading | ListBlock | Quote | Link | ImageBlock | Code | Table,
    Field(discriminator="type"),
]


def block_texts(block: Paragraph | Heading | ListBlock | Quote | Link | ImageBlock | Code | Table):
    """Readable text of a block, for search and completeness checks."""
    match block:
        case Paragraph() | Quote():
            return [plain_text(block.content)]
        case ListBlock():
            return [plain_text(item) for item in block.items]
        case Table():
            return [plain_text(cell) for row in block.rows for cell in row]
        case Code():
            return [block.code]
        case ImageBlock():
            return [block.caption]
        case _:
            return [block.text]


class Draft(StrictModel):
    title: Text = Field(default="", max_length=180)
    slug: Slug = ""
    description: Text = Field(default="", max_length=400)
    author_id: UUID | None = None
    category_id: UUID | None = None
    cover_media_id: UUID | None = None
    cover_alt: Text = Field(default="", max_length=300)
    seo_title: Text = Field(default="", max_length=120)
    seo_description: Text = Field(default="", max_length=320)
    blocks: list[Block] = Field(default_factory=list, max_length=250)


class SaveDraft(StrictModel):
    expected_revision: int = Field(ge=0)
    draft: Draft


class PublicationCreate(StrictModel):
    locale: Locale


class RevisionAction(StrictModel):
    expected_revision: int = Field(ge=1)


class PublishAction(RevisionAction):
    approved: Literal[True]
    featured: bool = False


class FeatureAction(StrictModel):
    featured: bool


class AuthorData(StrictModel):
    name: Text = Field(min_length=2, max_length=120)
    kind: AuthorKind = "person"
    bio_fr: Text = Field(default="", max_length=1500)
    bio_en: Text = Field(default="", max_length=1500)


class AuthorWrite(AuthorData):
    expected_revision: int = Field(default=0, ge=0)


class AuthorInfo(AuthorData):
    id: UUID
    revision: int
    usage: int = 0


class CategoryData(StrictModel):
    name_fr: Text = Field(min_length=2, max_length=120)
    slug_fr: Slug = Field(min_length=1)
    name_en: Text = Field(default="", max_length=120)
    slug_en: Slug | None = None


class CategoryWrite(CategoryData):
    expected_revision: int = Field(default=0, ge=0)


class CategoryInfo(CategoryData):
    id: UUID
    revision: int
    usage: int = 0


class MediaInfo(StrictModel):
    id: UUID
    label: str
    width: int
    height: int
    size: int
    created_at: datetime


Status = Literal["draft", "published", "changed", "archived"]


class TranslationInfo(StrictModel):
    locale: Locale
    revision: int
    status: Status
    draft: Draft
    published_slug: str | None
    published_at: datetime | None
    updated_at: datetime
    featured: bool


class RedirectInfo(StrictModel):
    locale: Locale
    slug: str


class PublicationInfo(StrictModel):
    id: UUID
    created_at: datetime
    archived_at: datetime | None
    translations: list[TranslationInfo]
    redirects: list[RedirectInfo]


class TranslationSummary(StrictModel):
    locale: Locale
    title: str
    revision: int
    status: Status
    category_id: UUID | None
    published_slug: str | None
    published_at: datetime | None
    updated_at: datetime
    featured: bool


class PublicationSummary(StrictModel):
    id: UUID
    created_at: datetime
    archived_at: datetime | None
    redirects: int
    translations: list[TranslationSummary]


class PublicationPage(StrictModel):
    items: list[PublicationSummary]
    total: int
    page: int
    page_size: int


class PublicAuthor(StrictModel):
    id: UUID
    name: str
    bio: str
    # Snapshots published before author kinds existed describe a person.
    kind: AuthorKind = "person"


class PublicCategory(StrictModel):
    id: UUID
    name: str
    slug: str


class PublicImage(StrictModel):
    id: UUID
    width: int
    height: int


class Article(StrictModel):
    id: UUID
    locale: Locale
    title: str
    slug: str
    description: str
    author: PublicAuthor | None
    category: PublicCategory | None
    cover: PublicImage | None
    cover_alt: str
    seo_title: str
    seo_description: str
    blocks: list[Block]
    images: list[PublicImage]
    published_at: datetime | None
    updated_at: datetime
    featured: bool
    translations: dict[str, str]


class ArticleCard(StrictModel):
    id: UUID
    locale: Locale
    title: str
    slug: str
    description: str
    author: PublicAuthor
    category: PublicCategory
    cover: PublicImage | None
    cover_alt: str
    published_at: datetime | None
    featured: bool


class ArticlePage(StrictModel):
    items: list[ArticleCard]
    total: int
    page: int
    page_size: int
    categories: list[PublicCategory]


class SitemapEntry(StrictModel):
    """Public address of one published translation, for the sitemap only."""

    id: UUID
    locale: Locale
    slug: str
    updated_at: datetime


class RedirectTarget(StrictModel):
    """Current public address of a publication reached through a former address."""

    slug: str
