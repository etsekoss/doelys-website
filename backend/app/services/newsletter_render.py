"""Newsletter emails, rendered from validated blocks.

One renderer serves the preview, the test sends and the campaign sends, so that the preview shows
exactly what subscribers receive. Every text is escaped; no HTML written by an editor is ever kept.
"""

from dataclasses import dataclass
from html import escape

from app.models import Locale
from app.schemas.editorial import (
    Code,
    Heading,
    ImageBlock,
    Link,
    ListBlock,
    Paragraph,
    Quote,
    Table,
    TextRun,
)
from app.schemas.newsletter import CampaignContent

# Marine & Arctic Blue, as on the site.
NAVY = "#071321"
INK = "#111e2d"
MUTED = "#4a5b6d"
ARCTIC = "#2e90de"
ARCTIC_DEEP = "#0f65a5"
MIST = "#eef4fa"
BORDER = "#d6e2ee"
FONT = "Arial, Helvetica, sans-serif"
MONO = "Consolas, Menlo, monospace"
SIGNATURE = "Think higher. Build better."

# Proposed texts, to be approved with the translations in docs/contenus.md.
TEXTS = {
    "fr": {
        "reason": "Vous recevez cet e-mail car vous êtes inscrit à la newsletter DOELYS.",
        "unsubscribe": "Se désabonner",
        "test": "Envoi de test : le lien de désabonnement de cet e-mail est inactif.",
    },
    "en": {
        "reason": "You are receiving this email because you subscribed to the DOELYS newsletter.",
        "unsubscribe": "Unsubscribe",
        "test": "Test send: the unsubscribe link of this email is inactive.",
    },
}
CONFIRMATION = {
    "fr": {
        "subject": "Confirmez votre inscription à la newsletter DOELYS",
        "intro": "Pour recevoir la newsletter DOELYS, confirmez votre inscription.",
        "action": "Confirmer mon inscription",
        "expiry": "Ce lien est valable 48 heures.",
        "ignore": "Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : "
        "aucune inscription ne sera enregistrée.",
    },
    "en": {
        "subject": "Confirm your subscription to the DOELYS newsletter",
        "intro": "To receive the DOELYS newsletter, please confirm your subscription.",
        "action": "Confirm my subscription",
        "expiry": "This link is valid for 48 hours.",
        "ignore": "If you did not request this, ignore this email: "
        "no subscription will be recorded.",
    },
}
UNSUBSCRIBE_PATHS = {"fr": "desabonnement", "en": "unsubscribe"}


@dataclass(frozen=True)
class Rendered:
    subject: str
    preheader: str
    html: str
    text: str


def page_url(site_url: str, locale: Locale, page: str, token: str) -> str:
    return f"{site_url}/{locale}/newsletter/{page}?token={token}"


def unsubscribe_url(site_url: str, locale: Locale, token: str) -> str:
    return page_url(site_url, locale, UNSUBSCRIBE_PATHS[locale], token)


def one_click_url(site_url: str, locale: Locale, token: str) -> str:
    return page_url(site_url, locale, "one-click", token)


def confirmation_url(site_url: str, locale: Locale, token: str) -> str:
    return page_url(site_url, locale, "confirmation", token)


def media_prefix(site_url: str, locale: Locale) -> str:
    return f"{site_url}/{locale}/newsletter/media"


def absolute(url: str, site_url: str) -> str:
    """Local paths become absolute: an email has no current address to resolve them against."""
    return f"{site_url}{url}" if url.startswith("/") else url


def attribute(value: str) -> str:
    return escape(value, quote=True)


def runs_html(runs: list[TextRun], site_url: str) -> str:
    parts = []
    for run in runs:
        html = escape(run.text).replace("\n", "<br>")
        if run.code:
            html = (
                f'<code style="font-family:{MONO};font-size:14px;background:{MIST};'
                f'padding:1px 4px;border-radius:3px">{html}</code>'
            )
        if run.bold:
            html = f"<strong>{html}</strong>"
        if run.italic:
            html = f"<em>{html}</em>"
        if run.href:
            html = (
                f'<a href="{attribute(absolute(run.href, site_url))}" '
                f'style="color:{ARCTIC_DEEP};text-decoration:underline">{html}</a>'
            )
        parts.append(html)
    return "".join(parts)


def runs_text(runs: list[TextRun], site_url: str) -> str:
    parts = []
    for run in runs:
        target = absolute(run.href, site_url) if run.href else None
        parts.append(f"{run.text} ({target})" if target and target != run.text else run.text)
    return "".join(parts)


TEXT_STYLE = f"font-family:{FONT};font-size:16px;line-height:1.6;color:{INK}"
PARAGRAPH = f"margin:0 0 16px;{TEXT_STYLE}"


def block_html(block: object, locale: Locale, site_url: str, media: str) -> str:
    match block:
        case Paragraph():
            return f'<p style="{PARAGRAPH}">{runs_html(block.content, site_url)}</p>'
        case Heading():
            size = 22 if block.level == 2 else 18
            return (
                f'<h{block.level} style="margin:28px 0 12px;font-family:{FONT};font-size:{size}px;'
                f'line-height:1.3;color:{NAVY}">{escape(block.text)}</h{block.level}>'
            )
        case ListBlock():
            tag = "ol" if block.ordered else "ul"
            items = "".join(
                f'<li style="margin:0 0 6px">{runs_html(item, site_url)}</li>'
                for item in block.items
            )
            return f'<{tag} style="margin:0 0 16px;padding-left:24px;{TEXT_STYLE}">{items}</{tag}>'
        case Quote():
            attribution = (
                f'<br><span style="color:{MUTED};font-size:14px">'
                f"— {escape(block.attribution)}</span>"
                if block.attribution
                else ""
            )
            return (
                f'<blockquote style="margin:0 0 16px;padding:4px 0 4px 16px;'
                f'border-left:3px solid {ARCTIC};{TEXT_STYLE}">'
                f"{runs_html(block.content, site_url)}{attribution}</blockquote>"
            )
        case Link():
            return (
                f'<p style="{PARAGRAPH}"><a href="{attribute(absolute(block.url, site_url))}" '
                f'style="color:{ARCTIC_DEEP};text-decoration:underline">{escape(block.text)}</a></p>'
            )
        case ImageBlock():
            caption = (
                f'<br><span style="font-family:{FONT};font-size:13px;color:{MUTED}">'
                f"{escape(block.caption)}</span>"
                if block.caption
                else ""
            )
            return (
                f'<p style="margin:0 0 20px"><img src="{attribute(f"{media}/{block.media_id}")}" '
                f'alt="{attribute(block.alt)}" width="552" '
                f'style="display:block;width:100%;max-width:552px;height:auto;border:0">{caption}</p>'
            )
        case Code():
            return (
                f'<pre style="margin:0 0 16px;padding:12px 14px;background:{NAVY};color:#e6f1fb;'
                f"font-family:{MONO};font-size:13px;line-height:1.5;white-space:pre-wrap;"
                f'word-break:break-word;border-radius:4px">{escape(block.code)}</pre>'
            )
        case Table():
            rows = []
            for index, row in enumerate(block.rows):
                header = block.header_row and index == 0
                tag = "th" if header else "td"
                scope = ' scope="col"' if header else ""
                cells = "".join(
                    f'<{tag}{scope} style="padding:8px 10px;border:1px solid {BORDER};'
                    f"text-align:left;vertical-align:top;font-family:{FONT};font-size:14px;"
                    f'color:{INK}{";background:" + MIST if header else ""}">'
                    f"{runs_html(cell, site_url)}</{tag}>"
                    for cell in row
                )
                rows.append(f"<tr>{cells}</tr>")
            caption = (
                f'<caption style="caption-side:bottom;padding-top:6px;font-family:{FONT};'
                f'font-size:13px;color:{MUTED};text-align:left">{escape(block.caption)}</caption>'
                if block.caption
                else ""
            )
            return (
                '<table role="table" cellpadding="0" cellspacing="0" '
                f'style="width:100%;border-collapse:collapse;margin:0 0 20px">{caption}'
                f"{''.join(rows)}</table>"
            )
    return ""


def block_text(block: object, locale: Locale, site_url: str) -> str:
    match block:
        case Paragraph():
            return runs_text(block.content, site_url)
        case Heading():
            return block.text.upper() if block.level == 2 else block.text
        case ListBlock():
            return "\n".join(
                f"{f'{number}.' if block.ordered else '-'} {runs_text(item, site_url)}"
                for number, item in enumerate(block.items, start=1)
            )
        case Quote():
            quote = f"« {runs_text(block.content, site_url)} »"
            return f"{quote}\n— {block.attribution}" if block.attribution else quote
        case Link():
            return f"{block.text} ({absolute(block.url, site_url)})"
        case ImageBlock():
            return f"[{block.alt}]" + (f"\n{block.caption}" if block.caption else "")
        case Code():
            return block.code
        case Table():
            lines = [" | ".join(runs_text(cell, site_url) for cell in row) for row in block.rows]
            return "\n".join([*lines, block.caption] if block.caption else lines)
    return ""


def layout(locale: Locale, preheader: str, body: str, footer: str) -> str:
    hidden = (
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">'
        f"{escape(preheader)}</div>"
        if preheader
        else ""
    )
    return (
        f'<!DOCTYPE html><html lang="{locale}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<meta name="color-scheme" content="light"><title>DOELYS</title></head>'
        f'<body style="margin:0;padding:0;background:{MIST}">{hidden}<main>'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="background:{MIST}">'
        '<tr><td align="center" style="padding:24px 12px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="max-width:600px;background:#ffffff;border-radius:6px">'
        f'<tr><td style="padding:22px 24px;background:{NAVY};border-radius:6px 6px 0 0">'
        f'<h1 style="margin:0;font-family:{FONT};font-size:20px;font-weight:bold;'
        'letter-spacing:2px;color:#ffffff">DOELYS</h1></td></tr>'
        f'<tr><td style="padding:28px 24px 12px">{body}</td></tr>'
        f'<tr><td style="padding:18px 24px 24px;border-top:1px solid {BORDER}">{footer}</td></tr>'
        "</table></td></tr></table></main></body></html>"
    )


def footer_html(locale: Locale, unsubscribe: str | None) -> str:
    texts = TEXTS[locale]
    link = (
        f'<a href="{attribute(unsubscribe)}" style="color:{ARCTIC_DEEP}">{texts["unsubscribe"]}</a>'
        if unsubscribe
        else f'<span style="color:{MUTED}">{texts["test"]}</span>'
    )
    small = f"margin:0 0 6px;font-family:{FONT};font-size:13px;line-height:1.5;color:{MUTED}"
    return (
        f'<p style="{small}"><strong style="color:{NAVY}">DOELYS</strong> · {SIGNATURE}</p>'
        f'<p style="{small}">{escape(texts["reason"])}</p><p style="{small}">{link}</p>'
    )


def colon(locale: Locale) -> str:
    return " :" if locale == "fr" else ":"


def render_campaign(
    content: CampaignContent,
    locale: Locale,
    site_url: str,
    unsubscribe: str | None,
    media: str | None = None,
) -> Rendered:
    """Render a campaign version. Without an unsubscribe link, the footer marks a test send.

    Images point to the public newsletter address, or to `media` for the back-office preview.
    """
    prefix = media or media_prefix(site_url, locale)
    body = "".join(block_html(block, locale, site_url, prefix) for block in content.blocks)
    texts = TEXTS[locale]
    text_blocks = [block_text(block, locale, site_url) for block in content.blocks]
    footer_text = f"DOELYS · {SIGNATURE}\n{texts['reason']}\n" + (
        f"{texts['unsubscribe']}{colon(locale)} {unsubscribe}" if unsubscribe else texts["test"]
    )
    text = "\n\n".join([*filter(None, text_blocks), "--", footer_text]) + "\n"
    return Rendered(
        subject=content.subject,
        preheader=content.preheader,
        html=layout(locale, content.preheader, body, footer_html(locale, unsubscribe)),
        text=text,
    )


def render_confirmation(locale: Locale, url: str) -> Rendered:
    texts = CONFIRMATION[locale]
    button = (
        f'<p style="margin:8px 0 20px"><a href="{attribute(url)}" style="display:inline-block;'
        f"padding:12px 20px;background:{ARCTIC_DEEP};color:#ffffff;font-family:{FONT};"
        f'font-size:15px;font-weight:bold;text-decoration:none;border-radius:4px">'
        f"{escape(texts['action'])}</a></p>"
    )
    body = (
        f'<p style="{PARAGRAPH}">{escape(texts["intro"])}</p>{button}'
        f'<p style="{PARAGRAPH}">{escape(texts["expiry"])}</p>'
        f'<p style="{PARAGRAPH}">{escape(texts["ignore"])}</p>'
    )
    small = f"margin:0;font-family:{FONT};font-size:13px;color:{MUTED}"
    footer = f'<p style="{small}"><strong style="color:{NAVY}">DOELYS</strong> · {SIGNATURE}</p>'
    text = (
        f"{texts['intro']}\n\n{texts['action']}{colon(locale)} {url}\n\n{texts['expiry']}\n\n"
        f"{texts['ignore']}\n\n--\nDOELYS · {SIGNATURE}\n"
    )
    return Rendered(
        subject=texts["subject"],
        preheader="",
        html=layout(locale, "", body, footer),
        text=text,
    )
