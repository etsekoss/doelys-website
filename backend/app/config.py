from typing import Literal, Self

from pydantic import EmailStr, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_ignore_empty=True, extra="ignore")


class DatabaseSettings(Settings):
    database_url: str


class ApiSettings(Settings):
    api_token: SecretStr
    max_inquiries_per_hour: int = 5


class EmailSettings(Settings):
    """Only the worker loads these, so the API never holds the Resend key."""

    email_backend: Literal["log", "resend"] = "log"
    notification_email: EmailStr
    email_from: str | None = None
    resend_api_key: SecretStr | None = None

    @model_validator(mode="after")
    def require_resend_values(self) -> Self:
        if self.email_backend == "resend" and not (self.email_from and self.resend_api_key):
            raise ValueError("EMAIL_FROM and RESEND_API_KEY are required to send with Resend")
        return self
