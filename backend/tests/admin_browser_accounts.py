"""Temporary browser fixtures, callable only against the explicit local development database.

This file is not included in the application image. Its output must go to an ignored local file.
"""

import hashlib
import hmac
import json
import os
import re
import secrets
import sys
from email import policy
from email.parser import BytesParser
from pathlib import Path
from uuid import UUID, uuid4

import pyotp
from sqlalchemy import delete, make_url, or_, select
from sqlalchemy.orm import Session

from app.config import DatabaseSettings
from app.db import get_engine
from app.models import (
    AdminAuditEvent,
    AdminLoginBucket,
    AdminUser,
    CareerSettings,
    EditorialAuthor,
    EditorialCategory,
    EditorialMedia,
    Inquiry,
    JobApplication,
    JobOffer,
    NewsletterCampaign,
    NewsletterSubscriber,
    OutboxEmail,
    Publication,
)
from app.security import get_settings
from app.services.admin_accounts import create_account
from app.services.application_files import remove as remove_cv
from app.services.editorial_media import path_for

if (
    os.environ.get("DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS") != "1"
    or get_settings().api_token.get_secret_value() != "development-only"
    or make_url(DatabaseSettings().database_url).host != "db"
    or make_url(DatabaseSettings().database_url).database != "doelys"
):
    sys.exit("Browser fixtures are restricted to the named local development stack")

if len(sys.argv) > 1:
    with open(sys.argv[1]) as source:
        fixtures = json.load(source)
    names = [entry["username"] for entry in fixtures.values()]
    if not names or not all(
        re.fullmatch(
            r"e2e_[a-f0-9]{16}_(chromium|firefox|webkit)_(fr|en)"
            r"(_(contacts|editor|publications|newsletter|campaigns|newsletter_editor|offers|offers_admin|offers_viewer"
            r"|dashboard|dashboard_static|dashboard_editor|dashboard_marketing|dashboard_recruiter))?",
            n,
        )
        for n in names
    ):
        sys.exit("Refusing an invalid fixture manifest")
    prefixes = {name[:20] for name in names}
    if len(prefixes) != 1:
        sys.exit("Refusing a fixture manifest with several prefixes")
    marker = prefixes.pop()
    removed_media = []
    removed_cvs = []
    captured = []
    with Session(get_engine()) as session, session.begin():
        users = list(session.scalars(select(AdminUser.id).where(AdminUser.username.in_(names))))

        def created(action: str) -> list[UUID]:
            """Editorial records these accounts wrote, according to their own audit events."""
            return list(
                session.scalars(
                    select(AdminAuditEvent.target_id).where(
                        AdminAuditEvent.actor_id.in_(users),
                        AdminAuditEvent.action == action,
                        AdminAuditEvent.target_id.is_not(None),
                    )
                )
            )

        # Test publications only exist through these accounts; other records also need the marker.
        session.execute(
            delete(Publication).where(Publication.id.in_(created("publication_created")))
        )
        session.execute(delete(JobOffer).where(JobOffer.id.in_(created("job_offer_created"))))
        candidate_emails = [f"{name}@example.com" for name in names]
        application_ids = list(
            session.scalars(
                select(JobApplication.id).where(JobApplication.email.in_(candidate_emails))
            )
        )
        application_mail = list(
            session.scalars(
                select(OutboxEmail.id).where(OutboxEmail.application_id.in_(application_ids))
            )
        )
        application_links = {str(id) for id in application_ids + created("application_erased")}
        removed_cvs = list(
            session.scalars(
                delete(JobApplication)
                .where(JobApplication.email.in_(candidate_emails))
                .returning(JobApplication.cv_key)
            )
        )
        saved = next(
            (entry["careerSettings"] for entry in fixtures.values() if "careerSettings" in entry),
            None,
        )
        last_setting_actor = session.scalar(
            select(AdminAuditEvent.actor_id)
            .where(AdminAuditEvent.action == "career_settings_saved")
            .order_by(AdminAuditEvent.created_at.desc(), AdminAuditEvent.id.desc())
            .limit(1)
        )
        if saved and last_setting_actor in users:
            settings = session.get(CareerSettings, 1, with_for_update=True)
            settings.spontaneous_enabled = saved["enabled"]
            settings.revision = saved["revision"]
        # Test campaigns also exist only through these accounts; test subscribers carry the marker.
        campaigns = created("newsletter_campaign_created")
        subscribers = list(
            session.scalars(
                select(NewsletterSubscriber.id).where(
                    NewsletterSubscriber.email.contains(marker, autoescape=True)
                )
            )
        )
        # Captured emails are named after their outbox row: list them before the rows go.
        captured = application_mail + list(
            session.scalars(
                select(OutboxEmail.id).where(
                    or_(
                        OutboxEmail.campaign_id.in_(campaigns),
                        OutboxEmail.subscriber_id.in_(subscribers),
                    )
                )
            )
        )
        session.execute(delete(NewsletterCampaign).where(NewsletterCampaign.id.in_(campaigns)))
        session.execute(delete(OutboxEmail).where(OutboxEmail.subscriber_id.in_(subscribers)))
        session.execute(
            delete(NewsletterSubscriber).where(NewsletterSubscriber.id.in_(subscribers))
        )
        removed_media = list(
            session.scalars(
                delete(EditorialMedia)
                .where(
                    EditorialMedia.id.in_(created("editorial_media_uploaded")),
                    EditorialMedia.label.contains(marker, autoescape=True),
                )
                .returning(EditorialMedia.id)
            )
        )
        session.execute(
            delete(EditorialAuthor).where(
                EditorialAuthor.id.in_(created("editorial_authors_saved")),
                EditorialAuthor.name.contains(marker, autoescape=True),
            )
        )
        session.execute(
            delete(EditorialCategory).where(
                EditorialCategory.id.in_(created("editorial_categories_saved")),
                EditorialCategory.name_fr.contains(marker, autoescape=True),
            )
        )
        session.execute(delete(AdminAuditEvent).where(AdminAuditEvent.actor_id.in_(users)))
        for entry in fixtures.values():
            if entry.get("inquiryId"):
                session.execute(
                    delete(Inquiry).where(
                        Inquiry.id == UUID(entry["inquiryId"]),
                        Inquiry.client_hash == f"browser-test:{entry['username']}",
                    )
                )
        session.execute(delete(AdminUser).where(AdminUser.id.in_(users)))
        # Drop only the account buckets created by this fixture; retain shared network history.
        key = get_settings().api_token.get_secret_value().encode()
        bucket_keys = [
            "account:" + hmac.new(key, name.encode(), hashlib.sha256).hexdigest() for name in names
        ]
        session.execute(delete(AdminLoginBucket).where(AdminLoginBucket.key.in_(bucket_keys)))
    for media_id in removed_media:
        path_for(media_id).unlink(missing_ok=True)
    for key in removed_cvs:
        remove_cv(key)
    if capture := os.environ.get("MAIL_CAPTURE_DIR"):
        for outbox_id in captured:
            for path in Path(capture).glob(f"*-{outbox_id}.eml"):
                path.unlink(missing_ok=True)
        # Erasing a subscriber deliberately removes the outbox relationship. Its captured
        # confirmation still belongs to this run: match only these exact synthetic recipients.
        recipients = {f"{name}{suffix}@example.com" for name in names for suffix in ("", "-test")}
        for path in Path(capture).glob("*.eml"):
            message = BytesParser(policy=policy.default).parsebytes(
                path.read_bytes(), headersonly=True
            )
            if str(message.get("To", "")).lower() in recipients:
                path.unlink(missing_ok=True)
            elif application_links:
                full = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
                body = full.get_body(preferencelist=("plain",))
                if body is not None and any(
                    f"/admin/applications/{id}" in body.get_content() for id in application_links
                ):
                    path.unlink(missing_ok=True)
    print("Temporary accounts, content and application documents removed")
else:
    fixtures = {}
    prefix = "e2e_" + secrets.token_hex(8)
    network = secrets.randbelow(65536)
    # One outer transaction prevents abandoned accounts if preparation fails partway through.
    with get_engine().begin() as connection:
        with Session(connection, join_transaction_mode="create_savepoint") as session:
            settings = session.get(CareerSettings, 1)
            career_settings = {
                "enabled": settings.spontaneous_enabled,
                "revision": settings.revision,
            }
        for project in ["chromium", "firefox", "webkit"]:
            for locale in ["fr", "en"]:
                for suffix, role in [
                    ("", "admin"),
                    ("_contacts", "admin"),
                    ("_editor", "editor"),
                    ("_publications", "editor"),
                    ("_newsletter", "marketing"),
                    ("_campaigns", "admin"),
                    ("_newsletter_editor", "editor"),
                    ("_offers", "recruiter"),
                    ("_offers_admin", "admin"),
                    ("_offers_viewer", "editor"),
                    # The dashboard tests run in parallel: one account each, so that no recovery
                    # sign-in revokes the session of another test.
                    ("_dashboard", "admin"),
                    ("_dashboard_static", "admin"),
                    ("_dashboard_editor", "editor"),
                    ("_dashboard_marketing", "marketing"),
                    ("_dashboard_recruiter", "recruiter"),
                ]:
                    username = f"{prefix}_{project}_{locale}{suffix}"
                    password = secrets.token_urlsafe(32)
                    secret = pyotp.random_base32()
                    with Session(connection, join_transaction_mode="create_savepoint") as session:
                        codes = create_account(session, username, password, secret, -1, role)
                    entry = {
                        "username": username,
                        "password": password,
                        "secret": secret,
                        "codes": codes,
                        "clientIp": (
                            f"198.18.{network // 256}.{(network + len(fixtures)) % 254 + 1}"
                        ),
                    }
                    if suffix == "_offers_admin":
                        entry["careerSettings"] = career_settings
                    if suffix == "_contacts":
                        inquiry_id = uuid4()
                        with (
                            Session(
                                connection, join_transaction_mode="create_savepoint"
                            ) as session,
                            session.begin(),
                        ):
                            session.add(
                                Inquiry(
                                    id=inquiry_id,
                                    kind="contact",
                                    locale=locale,
                                    name=f"Contact {username}",
                                    email="browser-inquiry@example.com",
                                    message=(
                                        "E2E only\n<script>window.__inquiryExecuted=true</script>"
                                        "\nMessage de test."
                                    ),
                                    client_hash=f"browser-test:{username}",
                                )
                            )
                        entry["inquiryId"] = str(inquiry_id)
                    fixtures[f"{project}-{locale}{suffix.replace('_', '-')}"] = entry
    print(json.dumps(fixtures))
