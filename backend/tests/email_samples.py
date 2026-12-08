"""Write every DOELYS email template with fictitious data, for a visual review.

Usage: python tests/email_samples.py <output directory>

Rendering only: no database, no network and no transport. Each sample is written as HTML, plain
text and a simulated .eml file in the local capture format, with the configured default senders
and reply mailboxes. Recipients use reserved example domains; links carry placeholder tokens.
The output directory must be ignored by Git (for instance .cache/).
"""

import sys
from datetime import UTC, datetime
from pathlib import Path

from app.schemas.newsletter import CampaignContent
from app.services import email_templates as templates
from app.services.emails import CaptureSender, Email, Routing
from app.services.newsletter_render import (
    confirmation_url,
    one_click_url,
    render_campaign,
    render_confirmation,
    unsubscribe_url,
)

SITE = "https://www.doelys.com"
APPLICANT = "ada.lovelace@example.com"
TEAM = "equipe@example.com"
RECORD = "00000000-0000-4000-8000-000000000001"
PLACEHOLDER = "exemple-de-jeton-fictif-sans-valeur-0000000"
RECEIVED = datetime(2026, 12, 8, 20, 14, tzinfo=UTC)
# Published offer titles; a title starting with a vowel is shown in the long-values sample.
POSITIONS = {"fr": "Consultant en cybersécurité", "en": "Cybersecurity consultant"}
LONG_TITLE = (
    "Architecte de la transformation numérique et de la gouvernance des données — "
    "pôle « Plateformes & Infrastructures » (H/F)"
)

NEWSLETTER = {
    "fr": {
        "subject": "Perspectives — décembre 2026",
        "preheader": "Exemple fictif de lettre pour la recette visuelle.",
        "blocks": [
            {"type": "heading", "level": 2, "text": "Titre d’exemple de la publication"},
            {
                "type": "paragraph",
                "content": [
                    {"text": "Ce paragraphe fictif montre la mise en forme des blocs : "},
                    {"text": "texte en gras", "bold": True},
                    {"text": ", "},
                    {"text": "italique", "italic": True},
                    {"text": " et "},
                    {"text": "lien intégré", "href": "/fr/publications"},
                    {"text": "."},
                ],
            },
            {"type": "heading", "level": 3, "text": "Intertitre d’exemple"},
            {
                "type": "list",
                "items": [
                    [{"text": "Premier point fictif"}],
                    [{"text": "Deuxième point, plus long, pour vérifier le retour à la ligne."}],
                ],
            },
            {
                "type": "quote",
                "content": [{"text": "Citation fictive pour la recette."}],
                "attribution": "Auteur fictif",
            },
            {"type": "link", "text": "Lire la publication →", "url": "/fr/publications"},
        ],
    },
    "en": {
        "subject": "Perspectives — December 2026",
        "preheader": "Fictitious newsletter sample for the visual review.",
        "blocks": [
            {"type": "heading", "level": 2, "text": "Sample publication title"},
            {
                "type": "paragraph",
                "content": [
                    {"text": "This fictitious paragraph shows the block formatting: "},
                    {"text": "bold text", "bold": True},
                    {"text": ", "},
                    {"text": "italics", "italic": True},
                    {"text": " and an "},
                    {"text": "inline link", "href": "/en/publications"},
                    {"text": "."},
                ],
            },
            {"type": "heading", "level": 3, "text": "Sample subheading"},
            {
                "type": "list",
                "items": [
                    [{"text": "First fictitious point"}],
                    [{"text": "Second point, longer, to check how the line wraps."}],
                ],
            },
            {
                "type": "quote",
                "content": [{"text": "Fictitious quote for the review."}],
                "attribution": "Fictitious author",
            },
            {"type": "link", "text": "Read the publication →", "url": "/en/publications"},
        ],
    },
}


def samples(locale: str, routing: Routing) -> dict[str, Email]:
    contact = routing.contact_reply_to
    recruitment = routing.recruitment_reply_to
    admin = f"{SITE}/{locale}/admin"
    content = CampaignContent.model_validate(NEWSLETTER[locale])
    one_click = {
        "List-Unsubscribe": f"<{one_click_url(SITE, locale, PLACEHOLDER)}>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    }
    letters = {
        "application-acknowledgement": templates.application_acknowledgement,
        "interview-invitation": templates.interview_invitation,
        "application-rejection": templates.application_rejection,
    }
    emails = {
        "contact-acknowledgement": routing.email(
            "contact",
            APPLICANT,
            contact,
            templates.contact_acknowledgement(locale, "Ada Lovelace", contact),
        ),
        "contact-notification": routing.email(
            "system",
            TEAM,
            contact,
            templates.contact_notification(
                locale, "Ada Lovelace", "quote", RECEIVED, f"{admin}/inquiries/{RECORD}"
            ),
        ),
        "application-notification": routing.email(
            "system",
            TEAM,
            recruitment,
            templates.application_notification(
                locale, "Ada Lovelace", POSITIONS[locale], f"{admin}/applications/{RECORD}"
            ),
        ),
        "application-notification-unsolicited": routing.email(
            "system",
            TEAM,
            recruitment,
            templates.application_notification(
                locale, "Ada Lovelace", None, f"{admin}/applications/{RECORD}"
            ),
        ),
        "subscription-confirmation": routing.email(
            "subscription",
            APPLICANT,
            contact,
            render_confirmation(
                locale, confirmation_url(SITE, locale, PLACEHOLDER), contact=contact
            ),
        ),
        "unsubscription-confirmation": routing.email(
            "subscription",
            APPLICANT,
            contact,
            templates.unsubscription_confirmation(locale, contact),
        ),
        "newsletter": routing.email(
            "newsletter",
            APPLICANT,
            contact,
            render_campaign(
                content, locale, SITE, unsubscribe_url(SITE, locale, PLACEHOLDER), contact=contact
            ),
            headers=one_click,
        ),
        "newsletter-test-send": routing.email(
            "newsletter",
            TEAM,
            contact,
            render_campaign(content, locale, SITE, None, contact=contact),
        ),
    }
    for name, function in letters.items():
        for suffix, position in (("", POSITIONS[locale]), ("-unsolicited", None)):
            emails[name + suffix] = routing.email(
                "recruitment",
                APPLICANT,
                recruitment,
                function(locale, "Ada", position, recruitment),
            )
    if locale == "fr":
        # Edge cases: a submitted name that is not a name, long values and special characters.
        emails["contact-acknowledgement-rejected-name"] = routing.email(
            "contact",
            APPLICANT,
            contact,
            templates.contact_acknowledgement(locale, "Visitez www.exemple.invalid", contact),
        )
        emails["application-acknowledgement-long-values"] = routing.email(
            "recruitment",
            APPLICANT,
            recruitment,
            templates.application_acknowledgement(
                locale, "Zoé-Hélène D’Alembert", LONG_TITLE, recruitment
            ),
        )
        emails["application-notification-long-values"] = routing.email(
            "system",
            TEAM,
            recruitment,
            templates.application_notification(
                locale,
                "Marie-Hélène de La Tour d’Auvergne-Lauraguais " + "Ñúñez " * 6,
                LONG_TITLE,
                f"{admin}/applications/{RECORD}",
            ),
        )
    return emails


def main(directory: Path) -> None:
    routing = Routing.defaults(TEAM)
    capture = directory / "capture"
    sender = CaptureSender(capture)
    count = 0
    for locale in ("fr", "en"):
        for name, email in samples(locale, routing).items():
            stem = f"{locale}-{name}"
            (directory / f"{stem}.html").write_text(email.html or "", encoding="utf-8")
            (directory / f"{stem}.txt").write_text(email.text, encoding="utf-8")
            sender.send(email, stem)
            [path] = capture.glob(f"*-{stem}.eml")
            path.replace(directory / f"{stem}.eml")
            count += 1
    capture.rmdir()
    print(f"{count} samples written to {directory}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python tests/email_samples.py <output directory>")
    target = Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    main(target)
