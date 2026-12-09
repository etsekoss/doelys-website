from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, SecretStr, StringConstraints, field_validator

from app.models import AdminRole

Username = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9._-]{2,63}$")]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Username
    password: SecretStr = Field(min_length=1, max_length=128)
    code: SecretStr = Field(min_length=1, max_length=64)

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        return value.strip().lower() if isinstance(value, str) else value


class AdminIdentity(BaseModel):
    id: UUID
    username: str
    role: AdminRole
    permissions: list[str]


class SessionInfo(BaseModel):
    user: AdminIdentity
    created_at: datetime
    expires_at: datetime
    recovery_used: bool


class LoginResponse(SessionInfo):
    session_token: str
    csrf_token: str


class AuditEvent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_id: UUID | None
    action: str
    target_id: UUID | None
    created_at: datetime
