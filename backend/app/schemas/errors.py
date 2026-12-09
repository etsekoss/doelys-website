from pydantic import BaseModel


class FieldError(BaseModel):
    field: str
    code: str


class ErrorResponse(BaseModel):
    """Machine-readable codes only: the frontend owns the translated messages."""

    code: str
    fields: list[FieldError] = []
