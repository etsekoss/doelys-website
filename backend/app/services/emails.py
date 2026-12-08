"""Email content and delivery."""

import logging
import os
import time
from collections.abc import Mapping
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.policy import SMTP
from email.utils import formatdate, make_msgid
from pathlib import Path
from typing import Protocol

import httpx2

from app.config import DEFAULT_REPLIES, DEFAULT_SENDERS, EmailSettings, RetentionSettings
from app.models import Locale, OutboxEmail
from app.services.email_design import Rendered
from app.services.email_templates import contact_acknowledgement, contact_notification

logger = logging.getLogger(__name__)

# Written into captured files only when an email has no configured sender.
SIMULATED_SENDER = "DOELYS <simulated@doelys.invalid>"


def single_line(value: str, name: str) -> str:
    if any(character in value for character in "\r\n\0"):
        raise ValueError(f"Email header {name} must be on a single line")
    return value


@dataclass(frozen=True)
class Email:
    to: str
    reply_to: str
    subject: str
    text: str
    html: str | None = None
    headers: dict[str, str] = field(default_factory=dict)
    # "Name <address>" of the sending domain; replies go to `reply_to`.
    sender: str | None = None

    def __post_init__(self) -> None:
        """No line break may reach a header: it would let a value add headers of its own."""
        for name in ("to", "reply_to", "subject", "sender"):
            if (value := getattr(self, name)) is not None:
                single_line(value, name)
        for name, value in self.headers.items():
            single_line(name, "name")
            single_line(value, name)


@dataclass(frozen=True)
class Routing:
    """Where each kind of email comes from, goes to and is answered."""

    notification_email: str
    recruitment_email: str
    senders: dict[str, str]
    contact_reply_to: str
    recruitment_reply_to: str
    notification_locale: Locale = "fr"

    @classmethod
    def from_settings(cls, settings: EmailSettings) -> Routing:
        return cls(
            notification_email=settings.notification_email,
            recruitment_email=settings.recruitment_notification_email
            or settings.notification_email,
            senders={
                channel: getattr(settings, f"email_from_{channel}") for channel in DEFAULT_SENDERS
            },
            contact_reply_to=settings.email_reply_to_contact,
            recruitment_reply_to=settings.email_reply_to_recruitment,
            notification_locale=settings.notification_locale,
        )

    @classmethod
    def defaults(cls, notification_email: str, recruitment_email: str | None = None) -> Routing:
        return cls(
            notification_email=notification_email,
            recruitment_email=recruitment_email or notification_email,
            senders=dict(DEFAULT_SENDERS),
            contact_reply_to=DEFAULT_REPLIES["contact"],
            recruitment_reply_to=DEFAULT_REPLIES["recruitment"],
        )

    def email(self, channel: str, to: str, reply_to: str, rendered: Rendered, **extra) -> Email:
        return Email(
            to=to,
            reply_to=reply_to,
            subject=rendered.subject,
            text=rendered.text,
            html=rendered.html,
            sender=self.senders[channel],
            **extra,
        )


def admin_url(site_url: str, locale: Locale, section: str, record_id: object) -> str:
    """Authenticated file of a record: the link alone gives no access."""
    return f"{site_url}/{locale}/admin/{section}/{record_id}"


def build_email(outbox: OutboxEmail, routing: Routing, site_url: str) -> Email:
    """Contact emails. The acknowledgement never repeats the message: anyone can type someone
    else's address in the form, and the notification leaves address and message in the
    administration."""
    inquiry = outbox.inquiry
    if outbox.kind == "acknowledgement":
        rendered = contact_acknowledgement(inquiry.locale, inquiry.name, routing.contact_reply_to)
        return routing.email("contact", inquiry.email, routing.contact_reply_to, rendered)
    locale = routing.notification_locale
    rendered = contact_notification(
        locale,
        inquiry.name,
        inquiry.kind,
        inquiry.created_at,
        admin_url(site_url, locale, "inquiries", inquiry.id),
    )
    return routing.email("system", routing.notification_email, routing.contact_reply_to, rendered)


class RateLimitedError(RuntimeError):
    """The provider asks to slow down; nothing was sent."""

    def __init__(self, message: str, retry_after: float) -> None:
        self.retry_after = retry_after
        super().__init__(message)


class EmailSender(Protocol):
    def send(self, email: Email, idempotency_key: str) -> str:
        """Send an email and return the provider's identifier. Raise on failure."""
        ...


class LogSender:
    """Simulated delivery for development."""

    def send(self, email: Email, idempotency_key: str) -> str:
        logger.info("Simulated email %s", idempotency_key)
        return f"simulated-{idempotency_key}"


class CaptureSender(LogSender):
    """Simulated delivery that also writes each email to a local directory, for development.

    The files hold working links: they are readable by their owner only and purged after a day.
    """

    def __init__(self, directory: Path) -> None:
        self._directory = directory
        directory.mkdir(parents=True, exist_ok=True)

    def send(self, email: Email, idempotency_key: str) -> str:
        # Keep ASCII URL headers intact (RFC 8058); a long token must not become an encoded word.
        message = EmailMessage(policy=SMTP.clone(max_line_length=998))
        # The configured sender, so that a review can check it; nothing leaves the machine.
        message["From"] = email.sender or SIMULATED_SENDER
        message["X-Doelys-Simulated"] = "1"
        message["To"] = email.to
        message["Reply-To"] = email.reply_to
        message["Subject"] = email.subject
        message["Date"] = formatdate(localtime=False)
        message["Message-ID"] = make_msgid(idstring=idempotency_key, domain="doelys.invalid")
        message["X-Doelys-Outbox"] = idempotency_key
        for name, value in email.headers.items():
            message[name] = value
        message.set_content(email.text)
        if email.html:
            message.add_alternative(email.html, subtype="html")
        path = self._directory / f"{time.time_ns()}-{idempotency_key}.eml"
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as file:
            file.write(bytes(message))
        return super().send(email, idempotency_key)

    def purge(self) -> None:
        # Kept for operator callers; use the central policy, holds and opt-in gate.
        from datetime import UTC, datetime

        from sqlalchemy.orm import Session

        from app.db import get_engine
        from app.services.retention_files import clean_files

        settings = RetentionSettings(email_capture_dir=self._directory)
        if settings.retention_purge_enabled:
            with Session(get_engine()) as session:
                clean_files(session, settings, now=datetime.now(UTC), apply=True)


class ResendSender:
    def __init__(
        self, api_key: str, sender: str, transport: httpx2.BaseTransport | None = None
    ) -> None:
        self._sender = sender
        self._client = httpx2.Client(
            base_url="https://api.resend.com",
            headers={"Authorization": f"Bearer {api_key}", "User-Agent": "doelys-backend"},
            timeout=10,
            transport=transport,
        )

    def send(self, email: Email, idempotency_key: str) -> str:
        body = {
            "from": email.sender or self._sender,
            "to": [email.to],
            "reply_to": email.reply_to,
            "subject": email.subject,
            "text": email.text,
        }
        if email.html:
            body["html"] = email.html
        if email.headers:
            body["headers"] = email.headers
        response = self._client.post(
            "/emails", headers={"Idempotency-Key": idempotency_key}, json=body
        )
        if response.status_code == 429:
            raise RateLimitedError(
                f"Resend 429: {response.text[:500]}", retry_after(response.headers)
            )
        if response.is_error:
            raise RuntimeError(f"Resend {response.status_code}: {response.text[:500]}")
        return response.json()["id"]


def retry_after(headers: Mapping[str, str]) -> float:
    """Seconds to wait, from Retry-After, between 1 second and 1 hour."""
    try:
        seconds = float(headers.get("retry-after", "1"))
    except ValueError:
        seconds = 1.0
    return min(max(seconds, 1.0), 3600.0)


def create_sender(settings: EmailSettings) -> EmailSender:
    if settings.email_backend == "resend":
        # Each email carries its sender; the system address is only a fallback.
        return ResendSender(settings.resend_api_key.get_secret_value(), settings.email_from_system)
    if settings.email_capture_dir is not None:
        return CaptureSender(settings.email_capture_dir)
    return LogSender()
