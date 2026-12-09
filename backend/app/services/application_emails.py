"""Recruitment emails: never echo free text written by the applicant nor attach documents.

Only the application itself enqueues emails. Status changes (interview, rejection) send nothing:
their templates exist in `email_templates`, but no business event uses them yet.
"""

from functools import cache

from sqlalchemy.orm import Session

from app.config import SiteSettings
from app.models import JobApplication, OutboxEmail
from app.services.email_templates import application_acknowledgement, application_notification
from app.services.emails import Email, Routing, admin_url

settings = cache(SiteSettings)


def enqueue(session: Session, application: JobApplication):
    session.add_all(
        [
            OutboxEmail(
                application_id=application.id, kind=kind, locale=application.locale, priority=0
            )
            for kind in ("application_acknowledgement", "application_notification")
        ]
    )


def compose(session: Session, outbox: OutboxEmail, routing: Routing) -> Email | None:
    application = session.get(JobApplication, outbox.application_id, with_for_update=True)
    if application is None or application.document_state != "clean":
        return None
    # The title of the published offer at the time of the application; empty when unsolicited.
    position = application.offer_title if application.kind == "offer" else None
    if outbox.kind == "application_acknowledgement":
        rendered = application_acknowledgement(
            application.locale, application.first_name, position, routing.recruitment_reply_to
        )
        return routing.email(
            "recruitment", application.email, routing.recruitment_reply_to, rendered
        )
    locale = routing.notification_locale
    rendered = application_notification(
        locale,
        f"{application.first_name} {application.last_name}",
        position,
        admin_url(settings().site_url, locale, "applications", application.id),
    )
    return routing.email(
        "system", routing.recruitment_email, routing.recruitment_reply_to, rendered
    )
