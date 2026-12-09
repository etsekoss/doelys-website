from email.utils import parseaddr
from pathlib import Path
from typing import Annotated, Literal, Self

from email_validator import validate_email
from pydantic import AfterValidator, AnyHttpUrl, EmailStr, Field, SecretStr, model_validator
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


# Professional mailboxes that receive replies, and one sending address per kind of email.
# Sending addresses never receive mail: replies always go to the professional mailboxes.
DEFAULT_REPLIES = {"contact": "contact@doelys.com", "recruitment": "recrutement@doelys.com"}
DEFAULT_SENDERS = {
    "contact": "DOELYS <contact@notifications.doelys.com>",
    "recruitment": "DOELYS <recrutement@notifications.doelys.com>",
    "system": "DOELYS <system@notifications.doelys.com>",
    "subscription": "DOELYS <newsletter@notifications.doelys.com>",
    "newsletter": "DOELYS <newsletter@news.doelys.com>",
}


class ReplySettings(Settings):
    """Reply mailboxes, also shown in signatures: the API reads them for previews."""

    email_reply_to_contact: EmailStr = DEFAULT_REPLIES["contact"]
    email_reply_to_recruitment: EmailStr = DEFAULT_REPLIES["recruitment"]


def sender_address(value: str) -> str:
    """A sender such as "DOELYS <contact@notifications.doelys.com>", on a single line."""
    _, address = parseaddr(value)
    if any(character in value for character in "\r\n") or not address or "@" not in address:
        raise ValueError("Invalid sender address")
    validate_email(address, check_deliverability=False)
    return value.strip()


Sender = Annotated[str, AfterValidator(sender_address)]


class EmailSettings(ReplySettings):
    """Only the worker loads these, so the API never holds the Resend key."""

    model_config = SettingsConfigDict(hide_input_in_errors=True)

    email_backend: Literal["log", "resend"] = "log"
    notification_email: EmailStr
    recruitment_notification_email: EmailStr | None = None
    # Internal notifications: language of the text and of the administration links.
    notification_locale: Literal["fr", "en"] = "fr"
    # Sending addresses; their domains are configured at the provider, outside this project.
    email_from_contact: Sender = DEFAULT_SENDERS["contact"]
    email_from_recruitment: Sender = DEFAULT_SENDERS["recruitment"]
    email_from_system: Sender = DEFAULT_SENDERS["system"]
    email_from_subscription: Sender = DEFAULT_SENDERS["subscription"]
    email_from_newsletter: Sender = DEFAULT_SENDERS["newsletter"]
    resend_transactional_api_key: SecretStr | None = None
    resend_editorial_api_key: SecretStr | None = None
    # Explicit allocations for DOELYS, agreed with the owner of the shared Resend account.
    # Zero deliberately prevents enabling real delivery without a budget decision.
    resend_daily_budget: int = Field(default=0, ge=0)
    resend_monthly_budget: int = Field(default=0, ge=0)
    resend_send_interval_ms: int = Field(default=1000, ge=1000, le=60_000)
    # Pause between two campaign emails, below the provider's rate limit.
    campaign_send_interval_ms: int = Field(default=600, ge=0, le=60_000)
    # Optional liveness marker for the production container healthcheck.
    worker_heartbeat_path: Path | None = None
    # Development only: simulated emails are also written to this directory.
    email_capture_dir: Path | None = None

    @model_validator(mode="after")
    def require_resend_values(self) -> Self:
        if self.email_backend == "resend":
            if not self.resend_transactional_api_key or not self.resend_editorial_api_key:
                raise ValueError(
                    "Both RESEND_TRANSACTIONAL_API_KEY and RESEND_EDITORIAL_API_KEY are required"
                )
            if self.resend_transactional_api_key == self.resend_editorial_api_key:
                raise ValueError("Resend sending keys must be distinct")
            if not self.resend_daily_budget or not self.resend_monthly_budget:
                raise ValueError(
                    "Explicit RESEND_DAILY_BUDGET and RESEND_MONTHLY_BUDGET are required"
                )
            for channel in DEFAULT_SENDERS:
                domain = (
                    parseaddr(getattr(self, f"email_from_{channel}"))[1].rsplit("@", 1)[-1].lower()
                )
                expected = (
                    "news.doelys.com" if channel == "newsletter" else "notifications.doelys.com"
                )
                if domain != expected:
                    raise ValueError(f"Invalid Resend sending domain for {channel}")
        if self.email_backend == "resend" and self.email_capture_dir is not None:
            raise ValueError("EMAIL_CAPTURE_DIR is for simulated sending only")
        return self
