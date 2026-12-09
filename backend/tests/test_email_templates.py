"""The nine DOELYS email templates, rendered without database or transport."""

import re
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser
from uuid import uuid4

import pytest

from app.schemas.newsletter import CampaignContent
from app.services import email_texts as texts
from app.services.email_design import SERIES, safe_url
from app.services.email_templates import (
    application_acknowledgement,
    application_notification,
    application_rejection,
    contact_acknowledgement,
    contact_notification,
    display_name,
    interview_invitation,
    newsletter,
    subscription_confirmation,
    unsubscription_confirmation,
)
from app.services.newsletter_render import render_campaign, render_confirmation

SITE = "https://www.doelys.com"
CONTACT = "contact@doelys.com"
RECRUITMENT = "recrutement@doelys.com"
ADMIN = f"{SITE}/fr/admin/applications/{uuid4()}"
CONFIRM = f"{SITE}/fr/newsletter/confirmation?token=" + "t" * 43
UNSUBSCRIBE = f"{SITE}/fr/newsletter/desabonnement?token=" + "u" * 43
RECEIVED = datetime(2026, 12, 8, 20, 14, tzinfo=UTC)
POSITION = "Ingénieur·e logiciel « plateforme »"
BLOCKS = ('<p style="margin:0">Premier article</p>', "Premier article")

TEMPLATES = {
    "contact_acknowledgement": lambda locale: contact_acknowledgement(locale, "Ada", CONTACT),
    "application_acknowledgement": lambda locale: application_acknowledgement(
        locale, "Ada", POSITION, RECRUITMENT
    ),
    "interview_invitation": lambda locale: interview_invitation(
        locale, "Ada", POSITION, RECRUITMENT
    ),
    "application_rejection": lambda locale: application_rejection(
        locale, "Ada", POSITION, RECRUITMENT
    ),
    "contact_notification": lambda locale: contact_notification(
        locale, "Ada Lovelace", "quote", RECEIVED, ADMIN
    ),
    "application_notification": lambda locale: application_notification(
        locale, "Ada Lovelace", POSITION, ADMIN
    ),
    "subscription_confirmation": lambda locale: subscription_confirmation(
        locale, CONFIRM, 48, CONTACT
    ),
    "unsubscription_confirmation": lambda locale: unsubscription_confirmation(locale, CONTACT),
    "newsletter": lambda locale: newsletter(
        locale, "Lettre de décembre", "Nos analyses", *BLOCKS, SITE, UNSUBSCRIBE, CONTACT
    ),
}
SUBJECTS = {
    "contact_acknowledgement": ("Votre demande", "Your enquiry"),
    "application_acknowledgement": ("Votre candidature", "Your application"),
    "interview_invitation": ("Suite à votre candidature", "Next steps in your application"),
    "application_rejection": ("Suite à votre candidature", "Update on your application"),
    "contact_notification": ("Nouvelle demande de contact", "New contact request"),
    "application_notification": ("Nouvelle candidature", "New application"),
    "subscription_confirmation": ("Confirmez votre abonnement", "Confirm your subscription"),
    "unsubscription_confirmation": ("Désabonnement confirmé", "Unsubscription confirmed"),
    "newsletter": ("Lettre de décembre", "Lettre de décembre"),
}
CASES = [(name, locale) for name in TEMPLATES for locale in ("fr", "en")]
VOID = {"meta", "br", "img", "hr", "input", "link"}


class Structure(HTMLParser):
    """Collects links and checks that every element is closed in order."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.links: list[str] = []
        self.images: list[str] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "a":
            self.links.append(values.get("href") or "")
        if tag == "img":
            self.images.append(values.get("src") or "")
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if not self.stack or self.stack.pop() != tag:
            self.errors.append(tag)


def parse(html: str) -> Structure:
    structure = Structure()
    structure.feed(html)
    structure.close()
    return structure


@pytest.mark.parametrize(("name", "locale"), CASES)
def test_every_template_renders_both_versions_in_each_language(name, locale):
    rendered = TEMPLATES[name](locale)
    subject = SUBJECTS[name][0 if locale == "fr" else 1]
    assert rendered.subject == subject
    assert rendered.preheader
    structure = parse(rendered.html)
    assert structure.errors == []
    assert structure.stack == []
    assert rendered.html.startswith(f'<!doctype html><html lang="{locale}">')
    assert f"<title>DOELYS | {subject}</title>" in rendered.html
    assert '<meta name="color-scheme" content="light">' in rendered.html
    assert rendered.html.count("<main>") == 1 and rendered.html.endswith("</main></body></html>")
    assert rendered.preheader in rendered.html
    for version in (rendered.html, rendered.text):
        assert "DOELYS" in version
        assert SITE in version
        # No leftover from the designs or from the texts.
        assert not re.search(r"preview-only|maquette|mockup", version, re.I)
        assert not re.search(r"\{\w+\}|None", version)
    assert "<script" not in rendered.html.lower()
    assert "javascript:" not in rendered.html.lower()
    assert "@import" not in rendered.html and "<link" not in rendered.html
    assert rendered.text.endswith("\n") and "<" not in rendered.text


@pytest.mark.parametrize(("name", "locale"), CASES)
def test_links_are_never_rewritten_and_no_tracking_is_added(name, locale):
    rendered = TEMPLATES[name](locale)
    structure = parse(rendered.html)
    assert structure.images == []
    paths = texts.PATHS[locale]
    allowed = {
        SITE,
        ADMIN,
        CONFIRM,
        UNSUBSCRIBE,
        f"mailto:{CONTACT}",
        f"mailto:{RECRUITMENT}",
        f"{SITE}{paths['privacy']}",
        f"{SITE}{paths['publications']}",
    }
    assert structure.links
    assert set(structure.links) <= allowed
    for href in structure.links:
        assert "utm_" not in href and "track" not in href
        assert href in rendered.text or href.startswith("mailto:")


@pytest.mark.parametrize("locale", ["fr", "en"])
def test_correspondence_texts_and_signatures_match_the_designs(locale):
    for function, catalogue in (
        (application_acknowledgement, texts.APPLICATION_ACKNOWLEDGEMENT),
        (interview_invitation, texts.INTERVIEW_INVITATION),
        (application_rejection, texts.APPLICATION_REJECTION),
    ):
        rendered = function(locale, "Ada", "Analyste", RECRUITMENT)
        for paragraph in catalogue[locale]["offer"]:
            assert paragraph.replace("{position}", "Analyste") in rendered.text
            first, _, last = paragraph.partition("{position}")
            assert first in rendered.html and last in rendered.html
        assert "<strong>Analyste</strong>" in rendered.html
        assert texts.TEAMS["recruitment"][locale] in rendered.text
        assert f'href="mailto:{RECRUITMENT}"' in rendered.html
        assert rendered.text.endswith(
            f"{texts.TEAMS['recruitment'][locale]}\nDOELYS — Think higher. Build better.\n"
            f"{RECRUITMENT}\n{SITE}\n"
        )
    contact = contact_acknowledgement(locale, "Ada Lovelace", CONTACT)
    greeting = "Bonjour Ada Lovelace," if locale == "fr" else "Hello Ada Lovelace,"
    assert contact.text.startswith(f"{greeting}\n\n")
    for paragraph in (*texts.CONTACT_ACKNOWLEDGEMENT[locale]["paragraphs"], texts.CLOSING[locale]):
        assert paragraph in contact.text and paragraph in contact.html
    assert texts.TEAMS["contact"][locale] in contact.html
    assert f'href="mailto:{CONTACT}"' in contact.html


@pytest.mark.parametrize(
    "function", [application_acknowledgement, interview_invitation, application_rejection]
)
def test_unsolicited_applications_use_their_own_wording(function):
    french = function("fr", "Ada", None, RECRUITMENT)
    english = function("en", "Ada", None, RECRUITMENT)
    assert "candidature spontanée" in french.text
    assert "unsolicited application" in english.text
    for rendered in (french, english):
        assert "<strong>" not in rendered.html
        assert "poste de" not in rendered.text and "position" not in rendered.text


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("Ada", "Ada"),
        ("  Zoé  ", "Zoé"),
        ("Jean-Luc D’Alembert", "Jean-Luc D’Alembert"),
        ("O'Brien", "O'Brien"),
        ("Núñez Ñandú", "Núñez Ñandú"),
        ("Zélie", "Zélie"),
        ("", None),
        (None, None),
        ("www.evil.com", None),
        ("https://evil.example", None),
        ("ada@example.com", None),
        ("Ada 2", None),
        ("Ada\nBcc", None),
        ("<b>Ada</b>", None),
        ("Ada  Lovelace", None),
        ("Gagnez 1000 €", None),
        ("A" * 41, None),
        ("Un Deux Trois Quatre Cinq", None),
        ("-Ada", None),
    ],
)
def test_only_names_that_look_like_names_are_greeted(value, expected):
    assert display_name(value) == expected


def test_a_rejected_name_falls_back_to_a_neutral_greeting():
    rendered = contact_acknowledgement("fr", "Cliquez sur www.evil.com", CONTACT)
    assert rendered.text.startswith("Bonjour,\n\n")
    assert "evil" not in rendered.html and "evil" not in rendered.text
    english = application_acknowledgement("en", "<script>", None, RECRUITMENT)
    assert english.text.startswith("Hello,\n\n")
    assert "script" not in english.html


def test_submitted_and_published_values_are_escaped():
    title = '<script>alert("x")</script> & co'
    rendered = application_acknowledgement("fr", "Ada", title, RECRUITMENT)
    assert "<script>" not in rendered.html
    assert "<strong>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co</strong>" in (
        rendered.html
    )
    assert title in rendered.text
    notice = application_notification("en", '"><img src=x>', title, ADMIN)
    assert "<img" not in notice.html and "&lt;img src=x&gt;" in notice.html
    campaign = newsletter("fr", "<b>Objet</b>", "<i>", *BLOCKS, SITE, None, CONTACT)
    assert "<title>DOELYS | &lt;b&gt;Objet&lt;/b&gt;</title>" in campaign.html
    assert "<b>Objet</b>" not in campaign.html and "<i>" not in campaign.html


def test_long_values_and_special_characters_are_kept_whole():
    title = "Responsable " + "transformation numérique " * 8 + "— l’équipe « Données »"
    rendered = application_acknowledgement("fr", "Zoé", title, RECRUITMENT)
    assert title in rendered.text and title in rendered.html
    assert rendered.text.startswith("Bonjour Zoé,")
    applicant = "Marie-Hélène\n  de la   Tour d’Auvergne " + "x" * 200
    notice = application_notification("fr", applicant, title, ADMIN)
    single = " ".join(applicant.split())
    assert f"Candidat : {single}\n" in notice.text
    assert single in notice.html
    assert "overflow-wrap:anywhere" in notice.html


@pytest.mark.parametrize("locale", ["fr", "en"])
def test_internal_notifications_show_only_the_summary_and_the_admin_link(locale):
    values = texts.CONTACT_NOTIFICATION[locale]
    contact = contact_notification(locale, "Ada Lovelace", "contact", RECEIVED, ADMIN)
    received = "8 décembre 2026 à 21:14" if locale == "fr" else "8 December 2026 at 21:14"
    colon = " :" if locale == "fr" else ":"
    assert f"{values['name']}{colon} Ada Lovelace\n" in contact.text
    assert f"{values['type']}{colon} {values['kinds']['contact']}\n" in contact.text
    assert f"{values['received']}{colon} {received}\n" in contact.text
    assert f"{texts.ADMIN_ACTION[locale]}{colon} {ADMIN}\n" in contact.text
    assert f'href="{ADMIN}"' in contact.html
    for text in (values["intro"], values["after"], values["note"]):
        assert text in contact.text
    labels = texts.APPLICATION_NOTIFICATION[locale]
    spontaneous = application_notification(locale, "Ada Lovelace", None, ADMIN)
    assert labels["position"] not in spontaneous.text
    assert labels["kinds"]["spontaneous"] in spontaneous.text
    offer = application_notification(locale, "Ada Lovelace", "Analyste", ADMIN)
    assert f"{labels['position']}{colon} Analyste\n" in offer.text
    assert labels["kinds"]["offer"] in offer.text
    # Internal emails point to the secure administration only.
    assert parse(offer.html).links == [ADMIN, SITE]


def test_dates_are_shown_in_paris_time():
    summer = contact_notification("fr", "Ada", "contact", datetime(2026, 7, 1, 10, 5), ADMIN)
    assert "1 juillet 2026 à 12:05" in summer.text
    winter = contact_notification(
        "en", "Ada", "quote", datetime(2027, 1, 31, 23, 30, tzinfo=UTC), ADMIN
    )
    assert "1 February 2027 at 00:30" in winter.text
    assert "Quote request" in winter.text


@pytest.mark.parametrize("locale", ["fr", "en"])
def test_subscription_emails_keep_the_double_opt_in(locale):
    values = texts.SUBSCRIPTION_CONFIRMATION[locale]
    rendered = render_confirmation(locale, CONFIRM, timedelta(hours=24))
    expiry = values["expiry"].format(hours=24)
    colon = " :" if locale == "fr" else ":"
    assert f"{values['action']}{colon} {CONFIRM}\n" in rendered.text
    assert expiry in rendered.text and expiry in rendered.html
    assert parse(rendered.html).links.count(CONFIRM) == 1
    assert values["note"] in rendered.text
    farewell = unsubscription_confirmation(locale, CONTACT)
    assert "token" not in farewell.html
    assert parse(farewell.html).links == [f"mailto:{CONTACT}", SITE]
    for paragraph in texts.UNSUBSCRIPTION_CONFIRMATION[locale]["paragraphs"]:
        assert paragraph in farewell.text


@pytest.mark.parametrize("locale", ["fr", "en"])
def test_newsletter_footer_distinguishes_campaigns_from_test_sends(locale):
    values = texts.NEWSLETTER[locale]
    campaign = newsletter(locale, "Objet", "Aperçu", *BLOCKS, SITE, UNSUBSCRIBE, CONTACT)
    colon = " :" if locale == "fr" else ":"
    assert f"{values['unsubscribe']}{colon} {UNSUBSCRIBE}\n" in campaign.text
    assert f'href="{UNSUBSCRIBE}"' in campaign.html
    assert values["test"] not in campaign.text
    test = newsletter(locale, "Objet", "Aperçu", *BLOCKS, SITE, None, CONTACT)
    assert values["test"] in test.text and values["test"] in test.html
    assert values["unsubscribe"] not in test.text and "token" not in test.html
    for rendered in (campaign, test):
        assert rendered.text.startswith(f"DOELYS — {SERIES.upper()}\n\nPremier article\n")
        # The series heads the campaign headings, written in capitals by the style only.
        assert re.search(rf"<h1 [^>]*text-transform:uppercase;[^>]*>{SERIES}</h1>", rendered.html)
        assert values["reason"] in rendered.text
        assert f"{SITE}{texts.PATHS[locale]['publications']}" in rendered.text
        assert f"{SITE}{texts.PATHS[locale]['privacy']}" in rendered.text


def test_campaign_blocks_take_the_editorial_frame():
    media = uuid4()
    content = CampaignContent.model_validate(
        {
            "subject": "Lettre",
            "preheader": "Aperçu",
            "blocks": [
                {"type": "heading", "level": 2, "text": "Analyse"},
                {"type": "heading", "level": 3, "text": "Détail"},
                {"type": "paragraph", "content": [{"text": "Lire "}, {"text": "<ici>"}]},
                {"type": "link", "text": "Lire l’article →", "url": "/fr/publications/a"},
                {"type": "image", "media_id": str(media), "alt": "Schéma"},
            ],
        }
    )
    rendered = render_campaign(content, "fr", SITE, UNSUBSCRIBE)
    assert 'class="sub"' in rendered.html and "Georgia" in rendered.html
    # Only a heading that opens the email loses its top margin, under the series label.
    assert '<h2 class="sub" style="margin:0px 0 13px;' in rendered.html
    assert '<h3 style="margin:20px 0 6px;' in rendered.html
    assert "&lt;ici&gt;" in rendered.html
    # A standalone link is a navy button pointing to the absolute address.
    assert f'href="{SITE}/fr/publications/a"' in rendered.html
    assert "Lire l’article &rarr;</a>" in rendered.html
    structure = parse(rendered.html)
    assert structure.errors == [] and structure.stack == []
    assert structure.images == [f"{SITE}/fr/newsletter/media/{media}"]
    assert 'width="532"' in rendered.html
    assert "Lire l’article → (https://www.doelys.com/fr/publications/a)" in rendered.text
    assert "[Schéma]" in rendered.text


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "data:text/html,x",
        "/fr/admin",
        "https://exa mple.com",
        "https://example.com/\r\nBcc:",
        "https:\\\\example.com",
        "mailto:nobody",
        "ftp://example.com",
    ],
)
def test_unsafe_links_are_refused(url):
    with pytest.raises(ValueError, match="Unsafe email link"):
        safe_url(url)
    with pytest.raises(ValueError):
        subscription_confirmation("fr", url, 48, CONTACT)


def test_safe_links_are_kept_as_written():
    for url in (CONFIRM, "http://localhost:3000/fr", f"mailto:{CONTACT}"):
        assert safe_url(url) == url
