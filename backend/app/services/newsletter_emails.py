"""Newsletter emails of the outbox, built at the moment of sending."""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.models import NewsletterCampaign, NewsletterSubscriber, OutboxEmail
from app.schemas.newsletter import CampaignContent
from app.services.campaigns import content_of, site_url, version_of
from app.services.emails import Email, Routing
from app.services.newsletter import token_hash
from app.services.newsletter_render import (
    confirmation_url,
    one_click_url,
    render_campaign,
    render_confirmation,
    unsubscribe_url,
)

TEST_PREFIX = "[TEST] "


def frozen_content(campaign: NewsletterCampaign, outbox: OutboxEmail) -> CampaignContent | None:
    version = version_of(campaign, outbox.locale)
    if version.snapshot is None:
        return None
    return content_of(version)


def compose(session: Session, outbox: OutboxEmail, routing: Routing) -> Email | None:
    """The email of a newsletter row, or None when it must no longer be sent.

    Eligibility is checked again here, just before sending: an address unsubscribed, suppressed
    or moved to another language since the row was written receives nothing.
    """
    site = site_url()
    reply_to = routing.contact_reply_to
    if outbox.kind == "campaign_test":
        if outbox.content_snapshot is None:
            return None
        content = CampaignContent.model_validate(
            {key: value for key, value in outbox.content_snapshot.items() if key != "media_ids"}
        )
        rendered = render_campaign(content, outbox.locale, site, None, contact=reply_to)
        return Email(
            to=outbox.to_address,
            reply_to=reply_to,
            subject=f"{TEST_PREFIX}{rendered.subject}",
            text=rendered.text,
            html=rendered.html,
            sender=routing.senders["newsletter"],
        )

    subscriber = (
        session.get(NewsletterSubscriber, outbox.subscriber_id)
        if outbox.subscriber_id is not None
        else None
    )
    if subscriber is None or outbox.secret is None:
        return None
    if outbox.kind == "newsletter_confirmation":
        current = subscriber.confirmation_token_hash == token_hash(outbox.secret)
        if (
            subscriber.status != "pending"
            or not current
            or subscriber.confirmation_expires_at is None
            or subscriber.confirmation_expires_at <= datetime.now(UTC)
        ):
            return None
        rendered = render_confirmation(
            subscriber.locale,
            confirmation_url(site, subscriber.locale, outbox.secret),
            contact=reply_to,
        )
        return routing.email("subscription", subscriber.email, reply_to, rendered)

    if subscriber.status != "active" or subscriber.locale != outbox.locale:
        return None
    campaign = session.get(NewsletterCampaign, outbox.campaign_id)
    content = frozen_content(campaign, outbox) if campaign is not None else None
    if content is None:
        return None
    rendered = render_campaign(
        content,
        outbox.locale,
        site,
        unsubscribe_url(site, outbox.locale, outbox.secret),
        contact=reply_to,
    )
    return routing.email(
        "newsletter",
        subscriber.email,
        reply_to,
        rendered,
        headers={
            # One-click unsubscription (RFC 8058), offered by mail clients next to the sender.
            "List-Unsubscribe": f"<{one_click_url(site, outbox.locale, outbox.secret)}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
    )
