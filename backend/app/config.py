from pathlib import Path
from typing import Literal, Self

from pydantic import AnyHttpUrl, EmailStr, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_ignore_empty=True, extra="ignore")


class RetentionSettings(Settings):
    # Destructive housekeeping is opt-in. Development and tests default to simulation.
    retention_purge_enabled: bool = False
    retention_contact_months: int = Field(default=12, ge=1)
    retention_application_months: int = Field(default=12, ge=1)
    retention_rejected_basis_reference: str = ""
    retention_pending_days: int = Field(default=30, ge=1)
    retention_session_days: int = Field(default=7, ge=1)
    retention_access_days: int = Field(default=30, ge=1)
    retention_audit_months: int = Field(default=12, ge=1)
    retention_email_days: int = Field(default=90, ge=1)
    retention_capture_hours: int = Field(default=24, ge=1)
    retention_backup_days: int = Field(default=30, ge=1)
    retention_access_log_dir: Path | None = None
    email_capture_dir: Path | None = None


class DatabaseSettings(Settings):
    database_url: str


class ApiSettings(Settings):
    api_token: SecretStr
    max_inquiries_per_hour: int = 5


class AdminSettings(Settings):
    model_config = SettingsConfigDict(
        env_file=(".env", ".env.admin"), env_ignore_empty=True, extra="ignore"
    )

    admin_encryption_key: SecretStr | None = None
    admin_session_hours: int = Field(default=8, ge=1, le=24)
    admin_idle_minutes: int = Field(default=30, ge=1, le=120)
    admin_login_account_limit: int = Field(default=10, ge=1, le=100)
    admin_login_network_limit: int = Field(default=30, ge=1, le=300)


class EditorialSettings(Settings):
    editorial_media_dir: Path = Path("/var/lib/doelys/editorial")


class ApplicationSettings(Settings):
    application_storage_dir: Path = Path("/var/lib/doelys/applications")
    applications_per_hour: int = Field(default=5, ge=1, le=100)
    applications_global_per_hour: int = Field(default=120, ge=1, le=10000)
    clamav_host: str = "clamav"
    clamav_port: int = Field(default=3310, ge=1, le=65535)
    clamav_timeout_seconds: int = Field(default=15, ge=1, le=60)


class SiteSettings(Settings):
    """Public address of the site, used in email links. The API and the worker both need it."""

    public_site_url: AnyHttpUrl

    @property
    def site_url(self) -> str:
        return str(self.public_site_url).rstrip("/")


class NewsletterSettings(Settings):
    newsletter_signups_per_hour: int = Field(default=5, ge=1, le=1000)
    # Signing secret of the provider's delivery events ("whsec_..."); without it, all are refused.
    resend_webhook_secret: SecretStr | None = None


class EmailSettings(Settings):
    """Only the worker loads these, so the API never holds the Resend key."""

    email_backend: Literal["log", "resend"] = "log"
    notification_email: EmailStr
    recruitment_notification_email: EmailStr | None = None
    email_from: str | None = None
    resend_api_key: SecretStr | None = None
    # Pause between two campaign emails, below the provider's rate limit.
    campaign_send_interval_ms: int = Field(default=600, ge=0, le=60_000)
    # Development only: simulated emails are also written to this directory.
    email_capture_dir: Path | None = None

    @model_validator(mode="after")
    def require_resend_values(self) -> Self:
        if self.email_backend == "resend" and not (self.email_from and self.resend_api_key):
            raise ValueError("EMAIL_FROM and RESEND_API_KEY are required to send with Resend")
        if self.email_backend == "resend" and self.email_capture_dir is not None:
            raise ValueError("EMAIL_CAPTURE_DIR is for simulated sending only")
        return self
