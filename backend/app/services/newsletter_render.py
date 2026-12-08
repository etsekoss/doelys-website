"""Newsletter emails, rendered from validated blocks.

One renderer serves the preview, the test sends and the campaign sends, so that the preview shows
exactly what subscribers receive. Every text is escaped; no HTML written by an editor is ever kept.
The frame (header, series, footer) comes from the editorial template of `email_templates`.
"""

from datetime import timedelta

from app.config import DEFAULT_REPLIES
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
from app.services import email_templates
from app.services.email_design import (
    ACCENT,
    BORDER,
    FONT,
    INK,
    LINK_STRONG,
    MONO,
    MUTED,
    NAVY,
    PANEL,
    SERIF,
    Rendered,
    attribute,
    button,
    escape,
    safe_url,
)
from app.services.newsletter import CONFIRMATION_LIFETIME

UNSUBSCRIBE_PATHS = {"fr": "desabonnement", "en": "unsubscribe"}
IMAGE_WIDTH = 532

__all__ = ["UNSUBSCRIBE_PATHS", "Rendered", "render_campaign", "render_confirmation"]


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


def href(url: str, site_url: str) -> str:
    return attribute(safe_url(absolute(url, site_url)))


def runs_html(runs: list[TextRun], site_url: str) -> str:
    parts = []
    for run in runs:
        html = escape(run.text).replace("\n", "<br>")
        if run.code:
            html = (
                f'<code style="font-family:{MONO};font-size:14px;background:{PANEL};'
                f'padding:1px 4px;border-radius:3px">{html}</code>'
            )
        if run.bold:
            html = f"<strong>{html}</strong>"
        if run.italic:
            html = f"<em>{html}</em>"
        if run.href:
            html = (
                f'<a href="{href(run.href, site_url)}" '
                f'style="color:{LINK_STRONG};text-decoration:underline">{html}</a>'
            )
        parts.append(html)
    return "".join(parts)


def runs_text(runs: list[TextRun], site_url: str) -> str:
    parts = []
    for run in runs:
        target = absolute(run.href, site_url) if run.href else None
        parts.append(f"{run.text} ({target})" if target and target != run.text else run.text)
    return "".join(parts)


TEXT_STYLE = f"font-family:{FONT};font-size:15px;line-height:23px;color:{INK}"
PARAGRAPH = f"margin:0 0 16px;{TEXT_STYLE}"


def block_html(
    block: object, locale: Locale, site_url: str, media: str, first: bool = False
) -> str:
    """`first` removes the top margin of a heading that opens the email, under the series."""
    match block:
        case Paragraph():
            return f'<p style="{PARAGRAPH}">{runs_html(block.content, site_url)}</p>'
        case Heading() if block.level == 2:
            return (
                f'<h2 class="sub" style="margin:{0 if first else 22}px 0 13px;font-family:{SERIF};'
                f"font-size:30px;"
                f'line-height:36px;font-weight:normal;letter-spacing:-.5px;color:{NAVY}">'
                f"{escape(block.text)}</h2>"
            )
        case Heading():
            return (
                f'<h{block.level} style="margin:{0 if first else 20}px 0 6px;font-family:{FONT};'
                f"font-size:19px;"
                f'line-height:25px;font-weight:bold;color:{NAVY}">'
                f"{escape(block.text)}</h{block.level}>"
            )
        case ListBlock():
            tag = "ol" if block.ordered else "ul"
            items = "".join(
                f'<li style="margin:0 0 6px">{runs_html(item, site_url)}</li>'
                for item in block.items
            )
            return f'<{tag} style="margin:0 0 16px;padding-left:22px;{TEXT_STYLE}">{items}</{tag}>'
        case Quote():
            attribution = (
                f'<br><span style="color:{MUTED};font-size:14px">'
                f"— {escape(block.attribution)}</span>"
                if block.attribution
                else ""
            )
            return (
                f'<blockquote style="margin:0 0 16px;padding:4px 0 4px 16px;'
                f'border-left:3px solid {ACCENT};{TEXT_STYLE}">'
                f"{runs_html(block.content, site_url)}{attribution}</blockquote>"
            )
        case Link():
            # A link on its own line is a call to action, as in the editorial design.
            label = block.text.rstrip(" →")
            return (
                f'<div style="margin:4px 0 20px">'
                f"{button(absolute(block.url, site_url), label, '12px 18px', radius=False)}</div>"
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
                f'alt="{attribute(block.alt)}" width="{IMAGE_WIDTH}" '
                f'style="display:block;width:100%;max-width:{IMAGE_WIDTH}px;height:auto;border:0">'
                f"{caption}</p>"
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
                    f'color:{INK}{";background:" + PANEL if header else ""}">'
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


def render_campaign(
    content: CampaignContent,
    locale: Locale,
    site_url: str,
    unsubscribe: str | None,
    media: str | None = None,
    contact: str = DEFAULT_REPLIES["contact"],
) -> Rendered:
    """Render a campaign version. Without an unsubscribe link, the footer marks a test send.

    Images point to the public newsletter address, or to `media` for the back-office preview.
    """
    prefix = media or media_prefix(site_url, locale)
    body = "".join(
        block_html(block, locale, site_url, prefix, first=index == 0)
        for index, block in enumerate(content.blocks)
    )
    text = "\n\n".join(
        filter(None, (block_text(block, locale, site_url) for block in content.blocks))
    )
    return email_templates.newsletter(
        locale, content.subject, content.preheader, body, text, site_url, unsubscribe, contact
    )


def render_confirmation(
    locale: Locale,
    url: str,
    lifetime: timedelta = CONFIRMATION_LIFETIME,
    contact: str = DEFAULT_REPLIES["contact"],
) -> Rendered:
    """Double opt-in email; the stated validity is the real lifetime of the link."""
    hours = int(lifetime.total_seconds() // 3600)
    return email_templates.subscription_confirmation(locale, url, hours, contact)
