"""The nine DOELYS email templates, rendered from plain values without database access.

Each function returns the subject, the preheader and the HTML and text versions, built from the
same texts. Applicants and contacts can type any address in the public forms: the emails sent to
them only show a name that looks like a name, and never any other submitted text.
"""

import re
import unicodedata
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.models import Locale
from app.services import email_texts as texts
from app.services.email_design import (
    BRAND,
    LINK_STRONG,
    MOTTO,
    MUTED,
    SEPARATOR,
    SERIES,
    SITE_DISPLAY,
    Rendered,
    button,
    card,
    details,
    editorial,
    escape,
    eyebrow,
    footer_links,
    heading,
    letter,
    link,
    note,
    paragraph,
    safe_url,
    text_paragraph,
)

ZONE = ZoneInfo("Europe/Paris")
# Words of letters separated by one space, hyphen or apostrophe: no digit, dot, "@" or link.
NAME = re.compile(r"[^\W\d_]+(?:[ '’-][^\W\d_]+)*")
NAME_MAX_LENGTH = 40
NAME_MAX_WORDS = 4


def display_name(value: str | None) -> str | None:
    """The name to greet, or None when it does not look like a name."""
    if not value:
        return None
    name = unicodedata.normalize("NFC", value.strip())
    if (
        len(name) > NAME_MAX_LENGTH
        or len(name.split(" ")) > NAME_MAX_WORDS
        or not NAME.fullmatch(name)
    ):
        return None
    return name


def greeting(locale: Locale, name: str | None) -> str:
    named, anonymous = texts.GREETING[locale]
    shown = display_name(name)
    return named.format(name=shown) if shown else anonymous


def colon(locale: Locale) -> str:
    return " :" if locale == "fr" else ":"


def single_line(value: str) -> str:
    """Submitted values shown to the team, on one line."""
    return " ".join(value.split())


def moment(locale: Locale, value: datetime) -> str:
    local = (value if value.tzinfo else value.replace(tzinfo=UTC)).astimezone(ZONE)
    return texts.DATE_FORMATS[locale].format(
        day=local.day,
        month=texts.MONTHS[locale][local.month - 1],
        year=local.year,
        time=f"{local:%H:%M}",
    )


# Family A: correspondence.


def correspondence(
    locale: Locale,
    values: dict,
    paragraphs: tuple[str, ...],
    name: str | None,
    team: str,
    address: str,
    position: str | None = None,
) -> Rendered:
    hello = greeting(locale, name)

    def as_html(text: str) -> str:
        html = escape(text)
        if not position:
            return html
        return html.replace("{position}", f"<strong>{escape(position)}</strong>")

    def as_text(text: str) -> str:
        return text.replace("{position}", position) if position else text

    closing = texts.CLOSING[locale]
    team_name = texts.TEAMS[team][locale]
    html = letter(
        locale,
        values["subject"],
        values["preheader"],
        [escape(hello), *(as_html(text) for text in paragraphs)],
        closing,
        team_name,
        address,
    )
    signature = f"{team_name}\n{BRAND} — {MOTTO}\n{address}\n{SITE_DISPLAY}"
    text = "\n\n".join([hello, *(as_text(text) for text in paragraphs), closing, signature])
    return Rendered(values["subject"], values["preheader"], html, f"{text}\n")


def contact_acknowledgement(locale: Locale, name: str | None, address: str) -> Rendered:
    values = texts.CONTACT_ACKNOWLEDGEMENT[locale]
    return correspondence(locale, values, values["paragraphs"], name, "contact", address)


def recruitment_letter(
    catalogue: dict, locale: Locale, first_name: str | None, position: str | None, address: str
) -> Rendered:
    """`position` is the published offer title; None for an unsolicited application."""
    values = catalogue[locale]
    paragraphs = values["offer"] if position else values["spontaneous"]
    return correspondence(
        locale, values, paragraphs, first_name, "recruitment", address, position or None
    )


def application_acknowledgement(
    locale: Locale, first_name: str | None, position: str | None, address: str
) -> Rendered:
    return recruitment_letter(
        texts.APPLICATION_ACKNOWLEDGEMENT, locale, first_name, position, address
    )


def interview_invitation(
    locale: Locale, first_name: str | None, position: str | None, address: str
) -> Rendered:
    """Prepared only: no business event sends it yet."""
    return recruitment_letter(texts.INTERVIEW_INVITATION, locale, first_name, position, address)


def application_rejection(
    locale: Locale, first_name: str | None, position: str | None, address: str
) -> Rendered:
    """Prepared only: no business event sends it yet."""
    return recruitment_letter(texts.APPLICATION_REJECTION, locale, first_name, position, address)


# Family B: internal notifications.


def notification(locale: Locale, values: dict, rows: list[tuple[str, str]], url: str) -> Rendered:
    action = texts.ADMIN_ACTION[locale]
    content = (
        eyebrow(values["eyebrow"], "1.3px")
        + heading(values["subject"], "0 0 16px")
        + text_paragraph(values["intro"], "0 0 22px")
        + details(rows)
        + text_paragraph(values["after"], "20px 0")
        + button(url, action)
    )
    footer = note(values["note"]) + footer_links(None)
    html = card(locale, values["subject"], values["preheader"], content, footer)
    lines = "\n".join(f"{label}{colon(locale)} {value}" for label, value in rows)
    text = (
        f"{values['eyebrow'].upper()}\n{values['subject']}\n\n{values['intro']}\n\n{lines}\n\n"
        f"{values['after']}\n{action}{colon(locale)} {safe_url(url)}\n\n--\n{values['note']}\n"
        f"{BRAND} · {SITE_DISPLAY}\n"
    )
    return Rendered(values["subject"], values["preheader"], html, text)


def contact_notification(
    locale: Locale, name: str, kind: str, received_at: datetime, url: str
) -> Rendered:
    """Name, kind and date only: the address and the message stay in the administration."""
    values = texts.CONTACT_NOTIFICATION[locale]
    rows = [
        (values["name"], single_line(name)),
        (values["type"], values["kinds"][kind]),
        (values["received"], moment(locale, received_at)),
    ]
    return notification(locale, values, rows, url)


def application_notification(
    locale: Locale, applicant: str, position: str | None, url: str
) -> Rendered:
    """`position` is the published offer title, None for an unsolicited application.

    Neither contact details, letter, preferred role nor CV: the file stays in the administration.
    """
    values = texts.APPLICATION_NOTIFICATION[locale]
    rows = [(values["applicant"], single_line(applicant))]
    if position:
        rows.append((values["position"], single_line(position)))
    rows.append((values["type"], values["kinds"]["offer" if position else "spontaneous"]))
    return notification(locale, values, rows, url)


# Family C: subscriptions.


def subscription_card(
    locale: Locale, values: dict, contact: str, action: tuple[str, str, str] | None = None
) -> tuple[str, str]:
    """HTML and text of a subscription email; `action` is (label, url, expiry)."""
    first, second = values["paragraphs"]
    content = (
        eyebrow(values["eyebrow"], "1.6px")
        + heading(values["heading"], "0 0 20px")
        + text_paragraph(first)
        + text_paragraph(second, "0")
    )
    lines = [values["eyebrow"].upper(), values["heading"], "", first, "", second]
    if action:
        label, url, expiry = action
        content += button(url, label, top=24) + paragraph(
            escape(expiry), "13px 0 0", f"font-size:12px;line-height:19px;color:{MUTED};"
        )
        lines += ["", f"{label}{colon(locale)} {safe_url(url)}", "", expiry]
    footer = note(values["note"]) + footer_links(contact)
    html = card(locale, values["subject"], values["preheader"], content, footer)
    lines += ["", "--", values["note"], f"{BRAND} · {contact} · {SITE_DISPLAY}"]
    return html, "\n".join(lines) + "\n"


def subscription_confirmation(locale: Locale, url: str, hours: int, contact: str) -> Rendered:
    """Double opt-in: `hours` is the real lifetime of the single-use confirmation link."""
    values = texts.SUBSCRIPTION_CONFIRMATION[locale]
    expiry = values["expiry"].format(hours=hours)
    html, text = subscription_card(locale, values, contact, (values["action"], url, expiry))
    return Rendered(values["subject"], values["preheader"], html, text)


def unsubscription_confirmation(locale: Locale, contact: str) -> Rendered:
    """Prepared only: sending it after an unsubscription has not been decided."""
    values = texts.UNSUBSCRIPTION_CONFIRMATION[locale]
    html, text = subscription_card(locale, values, contact)
    return Rendered(values["subject"], values["preheader"], html, text)


# Family D: editorial newsletter.


def newsletter(
    locale: Locale,
    subject: str,
    preheader: str,
    blocks_html: str,
    blocks_text: str,
    site_url: str,
    unsubscribe: str | None,
    contact: str,
) -> Rendered:
    """Campaign blocks in the editorial frame. Without `unsubscribe`, the email is a test send."""
    values = texts.NEWSLETTER[locale]
    paths = texts.PATHS[locale]
    publications = f"{site_url}{paths['publications']}"
    privacy = f"{site_url}{paths['privacy']}"
    more = link(
        publications,
        f"{values['more']} →",
        "display:inline-block;font-size:14px;line-height:22px;font-weight:bold;"
        f"color:{LINK_STRONG};text-decoration:underline;",
    )
    style = f"color:{LINK_STRONG};text-decoration:underline;"
    separator = f'<span class="footer-separator" style="color:{SEPARATOR};"> &nbsp;·&nbsp; </span>'
    last = (
        link(unsubscribe, values["unsubscribe"], style, "footer-link")
        if unsubscribe
        else f'<span style="color:{MUTED};">{escape(values["test"])}</span>'
    )
    footer = note(values["reason"]) + paragraph(
        link(privacy, values["privacy"], style, "footer-link") + separator + last,
        "0",
        "font-size:12px;line-height:20px;",
    )
    html = editorial(locale, subject, preheader, blocks_html, more, contact, footer)
    closing = (
        f"{values['unsubscribe']}{colon(locale)} {safe_url(unsubscribe)}"
        if unsubscribe
        else values["test"]
    )
    text = (
        f"{BRAND} — {SERIES.upper()}\n\n{blocks_text}\n\n"
        f"{values['more']}{colon(locale)} {publications}\n\n"
        f"--\n{BRAND} · {MOTTO}\n{SITE_DISPLAY}\n{contact}\n\n{values['reason']}\n"
        f"{values['privacy']}{colon(locale)} {privacy}\n{closing}\n"
    )
    return Rendered(subject, preheader, html, text)
