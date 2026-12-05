"""Email content and delivery."""

import logging
from dataclasses import dataclass
from typing import Protocol

import httpx2

from app.config import EmailSettings
from app.models import OutboxEmail

logger = logging.getLogger(__name__)

KIND_LABELS = {"contact": "contact", "quote": "devis"}

# Draft texts, to be approved with the translations in docs/content.
# They never include submitted content: anyone can type someone else's address in the form,
# so echoing the message would let strangers send their own text from the DOELYS domain.
ACKNOWLEDGEMENTS = {
    "fr": (
        "Votre demande a bien été transmise",
        "Bonjour,\n\nVotre demande a bien été transmise à DOELYS.\n\n"
        "DOELYS\nThink higher. Build better.\n",
    ),
    "en": (
        "Your request has been sent",
        "Hello,\n\nYour request has been sent to DOELYS.\n\nDOELYS\nThink higher. Build better.\n",
    ),
}


@dataclass(frozen=True)
class Email:
    to: str
    reply_to: str
    subject: str
    text: str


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


class EmailSender(Protocol):
    def send(self, email: Email, idempotency_key: str) -> str:
        """Send an email and return the provider's identifier. Raise on failure."""
        ...


class LogSender:
    """Simulated delivery for development."""

    def send(self, email: Email, idempotency_key: str) -> str:
        logger.info("Simulated email %s", idempotency_key)
        return f"simulated-{idempotency_key}"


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
        response = self._client.post(
            "/emails",
            headers={"Idempotency-Key": idempotency_key},
            json={
                "from": self._sender,
                "to": [email.to],
                "reply_to": email.reply_to,
                "subject": email.subject,
                "text": email.text,
            },
        )
        if response.is_error:
            raise RuntimeError(f"Resend {response.status_code}: {response.text[:500]}")
        return response.json()["id"]


def create_sender(settings: EmailSettings) -> EmailSender:
    if settings.email_backend == "resend":
        return ResendSender(settings.resend_api_key.get_secret_value(), settings.email_from)
    return LogSender()
