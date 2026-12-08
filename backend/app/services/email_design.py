"""Identity, colours and layouts shared by every DOELYS email (V1 designs approved by the owner).

The nine templates are assembled from these pieces only: a colour, the brand mark or a signature
changes here for all of them. Layouts follow mail-client constraints: presentation tables, inline
styles, Outlook conditional tables, system fonts, no script, no remote font and no tracking image.
Every dynamic value goes through `escape` or `attribute`, every link through `safe_url`.
"""

from dataclasses import dataclass
from html import escape as html_escape
from urllib.parse import urlsplit

from app.models import Locale

BRAND = "DOELYS"
MOTTO = "Think higher. Build better."
# Always displayed in full, whatever the environment that renders the email.
SITE_DISPLAY = "https://www.doelys.com"
# Provisional name of the editorial newsletter: change it here only.
SERIES = "Perspectives"

# Marine & Arctic Blue palette of the V1 designs.
NAVY = "#071b30"
BRAND_INK = "#14243d"
BUTTON = "#142d46"
INK = "#233549"
LETTER_INK = "#202936"
SIGNATURE_INK = "#334155"
SECONDARY = "#42566a"
MUTED = "#4a5d73"
MOTTO_INK = "#64748b"
LABEL = "#356a97"
LINK = "#244f76"
LINK_STRONG = "#245a87"
ACCENT = "#3986c5"
HEADER_TEXT = "#c9d8e9"
FOOTER_TEXT = "#d4dfeb"
DETAIL_LABEL = "#4a6078"
SEPARATOR = "#8799aa"
RULE = "#aebccd"
PAGE = "#eef2f6"
PANEL = "#f1f5f9"
FEATURE = "#eaf1f7"
FOOTER = "#f6f8fb"
BORDER = "#dce4ec"
FOOTER_RULE = "#e0e7ef"
WHITE = "#ffffff"
FONT = "Arial,Helvetica,sans-serif"
SERIF = "Georgia,'Times New Roman',serif"
MONO = "Consolas,Menlo,monospace"

LETTER_CSS = (
    "@media only screen and (max-width:480px){.content{padding:22px 18px!important}"
    ".brand{font-size:23px!important;letter-spacing:1px!important}"
    ".brand-cell{padding-right:14px!important}"
    ".details{padding-left:14px!important;font-size:12px!important}"
    ".motto{font-size:10px!important}}"
)
CARD_CSS = (
    "@media only screen and (max-width:620px){.outer{padding:16px 10px!important}"
    ".pad{padding-left:22px!important;padding-right:22px!important}"
    ".heading{font-size:26px!important;line-height:32px!important}"
    ".brand{font-size:23px!important}.motto{font-size:11px!important}"
    ".footer-link{display:block!important;line-height:24px!important}"
    ".footer-separator{display:none!important}}"
)
EDITORIAL_CSS = (
    "@media only screen and (max-width:640px){.outer{padding:14px 8px!important}"
    ".pad{padding-left:22px!important;padding-right:22px!important}"
    ".sub{font-size:24px!important;line-height:30px!important}"
    ".footer-link{display:block!important;line-height:26px!important}"
    ".footer-separator{display:none!important}"
    ".brand{font-size:23px!important}.motto{font-size:10px!important}}"
)
PRESENTATION = 'role="presentation" cellspacing="0" cellpadding="0" border="0"'


@dataclass(frozen=True)
class Rendered:
    subject: str
    preheader: str
    html: str
    text: str


def escape(value: str) -> str:
    return html_escape(value, quote=True)


attribute = escape


def safe_url(url: str) -> str:
    """Accept only web and mail links, without spaces or control characters.

    Quotes and angle brackets are left to `attribute`, which escapes them.
    """
    if any(ord(character) < 33 or character == "\\" for character in url):
        raise ValueError("Unsafe email link")
    parts = urlsplit(url)
    if parts.scheme in ("https", "http") and parts.netloc:
        return url
    if parts.scheme == "mailto" and "@" in parts.path:
        return url
    raise ValueError("Unsafe email link")


def brand_mark(variant: str) -> str:
    """The DOELYS mark. Only place to change when the final logo is approved."""
    style = {
        "signature": f"color:{BRAND_INK};font-size:30px;line-height:36px;letter-spacing:1.6px",
        "header": f"color:{WHITE};font-size:26px;line-height:32px;letter-spacing:1.6px",
        "footer": f"color:{WHITE};font-size:18px;line-height:24px;letter-spacing:1.4px",
    }[variant]
    return (
        f'<span class="brand" style="display:block;font-family:{FONT};font-weight:700;{style};">'
        f"{BRAND}</span>"
    )


def motto(variant: str) -> str:
    if variant == "signature":
        return (
            f'<span class="motto" style="display:block;font-size:11px;line-height:17px;'
            f'color:{MOTTO_INK};font-style:italic;">{MOTTO}</span>'
        )
    first, second = MOTTO.split(". ", 1)
    return (
        f'<span class="motto" style="font-size:12px;line-height:18px;color:{HEADER_TEXT};">'
        f"{first}.<br>{second}</span>"
    )


def link(url: str, label: str, style: str, css_class: str = "") -> str:
    classes = f' class="{css_class}"' if css_class else ""
    return f'<a{classes} href="{attribute(safe_url(url))}" style="{style}">{escape(label)}</a>'


def mailto(address: str, style: str, css_class: str = "") -> str:
    return link(f"mailto:{address}", address, style, css_class)


def site_link(style: str, css_class: str = "") -> str:
    return link(SITE_DISPLAY, SITE_DISPLAY, style, css_class)


def button(
    url: str, label: str, padding: str = "13px 20px", radius: bool = True, top: int = 0
) -> str:
    """Bulletproof button: a filled cell, so that Outlook keeps its background."""
    rounded = "border-radius:3px;" if radius else ""
    spacing = f' style="margin-top:{top}px;"' if top else ""
    return (
        f'<table {PRESENTATION}{spacing}><tr><td bgcolor="{BUTTON}" '
        f'style="{rounded}mso-padding-alt:{padding};">'
        f'<a href="{attribute(safe_url(url))}" style="display:inline-block;padding:{padding};'
        f"color:{WHITE};font-family:{FONT};font-size:14px;line-height:20px;font-weight:bold;"
        f'text-decoration:none;mso-padding-alt:0;">{escape(label)} &rarr;</a></td></tr></table>'
    )


def paragraph(html: str, margin: str = "0 0 14px", style: str = "") -> str:
    return f'<p style="margin:{margin};{style}">{html}</p>'


def hidden_preheader(text: str) -> str:
    return (
        '<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;'
        f'mso-hide:all;">{escape(text)}</div>'
    )


def document(locale: Locale, title: str, preheader: str, css: str, body: str, background: str):
    """Complete HTML document. Light colours are declared so that clients do not invert them."""
    return (
        f'<!doctype html><html lang="{locale}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<meta name="color-scheme" content="light">'
        '<meta name="supported-color-schemes" content="light">'
        f"<title>{escape(title)}</title><style>{css}</style></head>"
        f'<body style="margin:0;padding:0;background:{background};color:{INK};'
        f'font-family:{FONT};-webkit-text-size-adjust:100%;">'
        # The main landmark lets assistive technologies reach the content, in previews too.
        f"{hidden_preheader(preheader) if preheader else ''}<main>{body}</main></body></html>"
    )


def page_title(subject: str) -> str:
    return f"{BRAND} | {subject}"


# Family A: professional correspondence with an institutional signature.


def signature(team: str, address: str) -> str:
    details = (
        f'<strong style="font-size:14px;color:{BRAND_INK};">{escape(team)}</strong><br>'
        + mailto(address, f"color:{SIGNATURE_INK};text-decoration:none;overflow-wrap:anywhere;")
        + "<br>"
        + site_link(f"color:{LINK};text-decoration:underline;overflow-wrap:anywhere;")
    )
    return (
        f'<table {PRESENTATION} style="font-family:{FONT};"><tr>'
        f'<td class="brand-cell" valign="middle" style="padding:5px 22px 5px 0;">'
        f"{brand_mark('signature')}{motto('signature')}</td>"
        f'<td class="details" valign="middle" style="border-left:1px solid {RULE};'
        f'padding:5px 0 5px 22px;font-size:13px;line-height:22px;color:{SIGNATURE_INK};">'
        f"{details}</td></tr></table>"
    )


def letter(
    locale: Locale,
    subject: str,
    preheader: str,
    paragraphs: list[str],
    closing: str,
    team: str,
    address: str,
) -> str:
    """`paragraphs` are HTML fragments already escaped: the greeting first, then the body."""
    body = "".join(
        paragraph(html, "0 0 18px" if index == 0 else "0 0 14px")
        for index, html in enumerate(paragraphs[:-1])
    )
    body += paragraph(paragraphs[-1], "0 0 19px") + paragraph(escape(closing), "0 0 25px")
    content = (
        f'<table {PRESENTATION} width="100%" bgcolor="{WHITE}"><tr>'
        '<td class="content" align="left" style="padding:28px 32px 32px;">'
        f'<!--[if mso]><table {PRESENTATION} width="700"><tr><td><![endif]-->'
        f'<table {PRESENTATION} width="100%" style="max-width:700px;"><tr>'
        f'<td style="font-family:{FONT};font-size:15px;line-height:24px;color:{LETTER_INK};">'
        f"{body}{signature(team, address)}</td></tr></table>"
        "<!--[if mso]></td></tr></table><![endif]--></td></tr></table>"
    )
    return document(locale, page_title(subject), preheader, LETTER_CSS, content, WHITE)


# Families B and C: notification card with a navy header.


def masthead(padding: str = "23px 34px") -> str:
    return (
        f'<tr><td bgcolor="{NAVY}" class="pad" style="padding:{padding};'
        f'border-bottom:3px solid {ACCENT};"><table {PRESENTATION} width="100%"><tr>'
        f'<td>{brand_mark("header")}</td><td align="right">{motto("header")}</td>'
        "</tr></table></td></tr>"
    )


def eyebrow(text: str, spacing: str) -> str:
    return (
        f'<p style="margin:0 0 10px;font-size:11px;line-height:16px;letter-spacing:{spacing};'
        f'text-transform:uppercase;font-weight:bold;color:{LABEL};">{escape(text)}</p>'
    )


def heading(text: str, margin: str) -> str:
    return (
        f'<h1 class="heading" style="margin:{margin};font-family:{FONT};font-size:30px;'
        f'line-height:36px;font-weight:700;letter-spacing:-.7px;color:{NAVY};">{escape(text)}</h1>'
    )


def text_paragraph(text: str, margin: str = "0 0 12px") -> str:
    return paragraph(escape(text), margin, "font-size:15px;line-height:24px;")


def note(text: str) -> str:
    return paragraph(escape(text), "0 0 10px", f"font-size:12px;line-height:19px;color:{MUTED};")


def footer_links(contact: str | None) -> str:
    style = f"color:{LINK};text-decoration:underline;"
    links = site_link(style, "footer-link")
    if contact:
        separator = (
            f'<span class="footer-separator" style="color:{SEPARATOR};"> &nbsp;·&nbsp; </span>'
        )
        links = mailto(contact, style, "footer-link") + separator + links
    return paragraph(links, "0", "font-size:12px;line-height:20px;")


def details(rows: list[tuple[str, str]]) -> str:
    """Label/value panel of the internal notifications; values are escaped here."""
    cells = []
    for index, (label, value) in enumerate(rows):
        border = f"1px solid {BORDER}" if index < len(rows) - 1 else "0"
        cells.append(
            f'<tr><td style="padding:8px 0;vertical-align:top;font-size:12px;line-height:20px;'
            f'color:{DETAIL_LABEL};width:33%;border-bottom:{border};">{escape(label)}</td>'
            f'<td style="padding:8px 0 8px 12px;vertical-align:top;font-size:14px;line-height:20px;'
            f"color:{BUTTON};font-weight:600;overflow-wrap:anywhere;word-break:break-word;"
            f'border-bottom:{border};">{escape(value)}</td></tr>'
        )
    return (
        f'<table {PRESENTATION} width="100%" bgcolor="{PANEL}"><tr>'
        f'<td style="padding:7px 15px;border-left:3px solid {ACCENT};">'
        f'<table {PRESENTATION} width="100%" style="table-layout:fixed;">{"".join(cells)}'
        "</table></td></tr></table>"
    )


def card(locale: Locale, subject: str, preheader: str, content: str, footer: str) -> str:
    body = (
        f'<table {PRESENTATION} width="100%" bgcolor="{PAGE}"><tr>'
        '<td class="outer" align="center" style="padding:40px 20px;">'
        f'<!--[if mso]><table {PRESENTATION} width="560"><tr><td><![endif]-->'
        f'<table {PRESENTATION} width="100%" style="max-width:560px;border:1px solid {BORDER};" '
        f'bgcolor="{WHITE}">{masthead()}'
        f'<tr><td class="pad" style="padding:30px 34px 28px;">{content}</td></tr>'
        f'<tr><td bgcolor="{FOOTER}" class="pad" style="padding:19px 34px 20px;'
        f'border-top:1px solid {FOOTER_RULE};">{footer}</td></tr></table>'
        "<!--[if mso]></td></tr></table><![endif]--></td></tr></table>"
    )
    return document(locale, page_title(subject), preheader, CARD_CSS, body, PAGE)


# Family D: editorial newsletter.


def editorial(
    locale: Locale, subject: str, preheader: str, blocks: str, more: str, contact: str, footer: str
) -> str:
    """`blocks` is the rendered campaign; `more` links to all publications."""
    # The series is the first-level heading: campaign titles are second-level headings.
    series = (
        f'<tr><td class="pad" style="padding:25px 34px 6px;"><h1 style="margin:0;'
        f"font-family:{FONT};font-size:11px;line-height:16px;font-weight:bold;"
        f'letter-spacing:1.8px;text-transform:uppercase;color:{LABEL};">'
        f"{escape(SERIES)}</h1></td></tr>"
    )
    signature_block = (
        f'<tr><td class="pad" bgcolor="{NAVY}" style="padding:23px 34px;color:{FOOTER_TEXT};">'
        f'<div style="margin:0 0 9px;">{brand_mark("footer")}</div>'
        + paragraph(
            site_link(f"color:{WHITE};text-decoration:underline;"),
            "0 0 6px",
            "font-size:13px;line-height:21px;",
        )
        + paragraph(
            mailto(contact, f"color:{FOOTER_TEXT};text-decoration:underline;"),
            "0",
            "font-size:13px;line-height:21px;",
        )
        + "</td></tr>"
    )
    body = (
        f'<table {PRESENTATION} width="100%" bgcolor="{PAGE}"><tr>'
        '<td align="center" class="outer" style="padding:30px 16px;">'
        f'<!--[if mso]><table {PRESENTATION} width="600"><tr><td><![endif]-->'
        f'<table {PRESENTATION} width="100%" bgcolor="{WHITE}" '
        f'style="max-width:600px;border:1px solid {BORDER};">'
        f"{masthead('23px 34px 22px')}{series}"
        f'<tr><td class="pad" style="padding:14px 34px 6px;font-family:{FONT};font-size:15px;'
        f'line-height:23px;color:{INK};">{blocks}</td></tr>'
        f'<tr><td class="pad" style="padding:5px 34px 26px;">{more}</td></tr>'
        f"{signature_block}"
        f'<tr><td bgcolor="{FOOTER}" class="pad" style="padding:17px 34px 20px;'
        f'border-top:1px solid {BORDER};">{footer}</td></tr></table>'
        "<!--[if mso]></td></tr></table><![endif]--></td></tr></table>"
    )
    return document(locale, page_title(subject), preheader, EDITORIAL_CSS, body, PAGE)
