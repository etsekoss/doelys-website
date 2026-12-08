"""Minimal recruitment emails: never echo candidate content or attach documents."""

from functools import cache

from sqlalchemy.orm import Session

from app.config import SiteSettings
from app.models import JobApplication, OutboxEmail
from app.services.emails import Email

settings = cache(SiteSettings)
ACKNOWLEDGEMENTS = {
    "fr": (
        "Votre candidature a bien été reçue",
        "Bonjour,\n\nVotre candidature a bien été reçue. "
        "Merci de l’intérêt que vous portez à DOELYS.\n\nDOELYS\nThink higher. Build better.\n",
    ),
    "en": (
        "Your application has been received",
        "Hello,\n\nYour application has been received. "
        "Thank you for your interest in DOELYS.\n\nDOELYS\nThink higher. Build better.\n",
    ),
}


def enqueue(session: Session, application: JobApplication):
    session.add_all(
        [
            OutboxEmail(
                application_id=application.id, kind=kind, locale=application.locale, priority=0
            )
            for kind in ("application_acknowledgement", "application_notification")
        ]
    )


def compose(session: Session, outbox: OutboxEmail, recipient: str) -> Email | None:
    application = session.get(JobApplication, outbox.application_id, with_for_update=True)
    if application is None or application.document_state != "clean":
        return None
    if outbox.kind == "application_acknowledgement":
        subject, text = ACKNOWLEDGEMENTS[application.locale]
        return Email(to=application.email, reply_to=recipient, subject=subject, text=text)
    url = f"{settings().site_url}/fr/admin/applications/{application.id}"
    return Email(
        to=recipient,
        reply_to=recipient,
        subject="Nouvelle candidature reçue — DOELYS",
        text="Une nouvelle candidature a été reçue.\n\n"
        f"Consultez sa fiche dans l’administration sécurisée :\n{url}\n\nDOELYS\n",
    )
