from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.models import InquiryKind, Locale

# The name ends up in an email subject, so it must stay on a single line.
Name = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=2, max_length=120, pattern=r"^[^\x00-\x1F\x7F]+$"
    ),
]
# PostgreSQL text cannot store NUL characters.
Message = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=10, max_length=3000, pattern=r"^[^\x00]+$"),
]


class InquiryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: InquiryKind = "contact"
    locale: Locale
    name: Name
    email: EmailStr
    message: Message
    # Hidden field of the form: only a robot fills it in.
    website: Annotated[Literal[""], Field(exclude=True)] = ""


class InquiryCreated(BaseModel):
    id: UUID
