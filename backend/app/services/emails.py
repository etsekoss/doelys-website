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

from app.config import EmailSettings, RetentionSettings
from app.models import OutboxEmail

logger = logging.getLogger(__name__)

KIND_LABELS = {"contact": "contact", "quote": "devis"}
SIMULATED_SENDER = "DOELYS <simulated@doelys.invalid>"

# Draft texts, to be approved with the translations in docs/contenus.md.
# They never include submitted content: anyone can type someone else's address in the form,
# so echoing the message would let strangers send their own text from the DOELYS domain.
ACKNOWLEDGEMENTS = {
    "fr": (
        "Votre demande a bien été reçue",
        "Bonjour,\n\nNous avons bien reçu votre demande.\n\nDOELYS\nThink higher. Build better.\n",
    ),
    "en": (
        "Your request has been received",
        "Hello,\n\nWe have received your request.\n\nDOELYS\nThink higher. Build better.\n",
    ),
}


@dataclass(frozen=True)
class Email:
    to: str
    reply_to: str
    subject: str
    text: str
    html: str | None = None
    headers: dict[str, str] = field(default_factory=dict)


def build_email(outbox: OutboxEmail, notification_email: str) -> Email:
    inquiry = outbox.inquiry
    if outbox.kind == "acknowledgement":
        subject, text = ACKNOWLEDGEMENTS[inquiry.locale]
        return Email(to=inquiry.email, reply_to=notification_email, subject=subject, text=text)
    return Email(
        to=notification_email,
        reply_to=inquiry.email,
        subject=f"Nouvelle demande de {KIND_LABELS[inquiry.kind]} : {inquiry.name}",
        text=(
            f"Nom : {inquiry.name}\n"
            f"E-mail : {inquiry.email}\n"
            f"Langue : {inquiry.locale}\n"
            f"Reçue le : {inquiry.created_at:%d/%m/%Y à %H:%M %Z}\n"
            f"Référence : {inquiry.id}\n\n"
            f"{inquiry.message}\n"
        ),
    )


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
        message["From"] = SIMULATED_SENDER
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
            "from": self._sender,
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
        return ResendSender(settings.resend_api_key.get_secret_value(), settings.email_from)
    if settings.email_capture_dir is not None:
        return CaptureSender(settings.email_capture_dir)
    return LogSender()
