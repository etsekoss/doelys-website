from typing import Annotated, Literal
from uuid import UUID

from pydantic import EmailStr, StringConstraints, field_validator, model_validator

from app.models import Locale
from app.schemas.editorial import StrictModel

PRIVACY_VERSION = "applications-2026-12-08-retention-draft"
SingleLine = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=120, pattern=r"^[^\x00-\x1f\x7f]*$")
]
PersonName = Annotated[SingleLine, StringConstraints(min_length=1)]
WebLink = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class ApplicationCreate(StrictModel):
    submission_id: UUID
    locale: Locale
    kind: Literal["offer", "spontaneous"]
    offer_id: UUID | None = None
    first_name: PersonName
    last_name: PersonName
    email: EmailStr
    phone: SingleLine = ""
    cover_letter: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=10000, pattern=r"^[^\x00]*$")
    ] = ""
    linkedin: WebLink = ""
    portfolio: WebLink = ""
    desired_role: SingleLine = ""
    privacy: Literal[True]
    privacy_version: Literal[PRIVACY_VERSION]
    website: Literal[""] = ""

    @field_validator("linkedin", "portfolio")
    @classmethod
    def safe_link(cls, value: str) -> str:
        from urllib.parse import urlsplit

        if not value:
            return value
        try:
            url = urlsplit(value)
            if (
                url.scheme not in {"http", "https"}
                or not url.hostname
                or url.username
                or url.password
                or any(ord(c) < 33 for c in value)
            ):
                raise ValueError("unsafe_link")
            _ = url.port
        except ValueError as error:
            raise ValueError("unsafe_link") from error
        return value

    @model_validator(mode="after")
    def consistent_target(self):
        if (self.kind == "offer") != (self.offer_id is not None):
            raise ValueError("invalid_target")
        if self.kind == "offer" and self.desired_role:
            raise ValueError("invalid_target")
        return self


class ApplicationReceived(StrictModel):
    status: Literal["received"] = "received"


class ApplicationTarget(StrictModel):
    kind: Literal["offer", "spontaneous"]
    offer_id: UUID | None
    title: str
