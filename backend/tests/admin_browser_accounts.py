"""Temporary browser accounts, created only in the disposable test stack of compose.test.yaml.

This file is not included in the application image. Its output must go to an ignored local file.
scripts/test-admin.ps1 removes the whole stack after each run: these accounts and everything the
tests write go with it, so nothing is cleaned record by record.
"""

import json
import os
import secrets
import sys
from uuid import uuid4

import pyotp
from sqlalchemy import make_url
from sqlalchemy.orm import Session

from app.config import DatabaseSettings
from app.db import get_engine
from app.models import Inquiry
from app.security import get_settings
from app.services.admin_accounts import create_account

database = make_url(DatabaseSettings().database_url)
if (
    os.environ.get("DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS") != "1"
    or get_settings().api_token.get_secret_value() != "test-only"
    or database.host != "db"
    or database.database != "doelys_e2e"
):
    sys.exit("Browser fixtures are restricted to the disposable test stack (compose.test.yaml)")

fixtures = {}
prefix = "e2e_" + secrets.token_hex(8)
network = secrets.randbelow(65536)
# One outer transaction prevents abandoned accounts if preparation fails partway through.
with get_engine().begin() as connection:
    for project in ["chromium", "firefox", "webkit"]:
        for locale in ["fr", "en"]:
            for suffix, role in [
                ("", "admin"),
                ("_contacts", "admin"),
                ("_editor", "editor"),
                # The navigation tests sign in beside the inquiry and newsletter tests:
                # their own accounts.
                ("_navigation", "admin"),
                ("_navigation_editor", "editor"),
                ("_publications", "editor"),
                # The editorial deletion step: the contacts account signs in at the same time.
                ("_publications_admin", "admin"),
                ("_newsletter", "marketing"),
                ("_campaigns", "admin"),
                ("_newsletter_editor", "editor"),
                ("_offers", "recruiter"),
                ("_offers_admin", "admin"),
                ("_offers_viewer", "editor"),
                # Applications and their follow-up run beside the offer tests: their own accounts,
                # since a recovery sign-in revokes the other sessions of the same account.
                ("_applications", "recruiter"),
                ("_applications_admin", "admin"),
                ("_recruitment", "recruiter"),
                ("_recruitment_viewer", "editor"),
                ("_recruitment_admin", "admin"),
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
                    "clientIp": f"198.18.{network // 256}.{(network + len(fixtures)) % 254 + 1}",
                }
                if suffix == "_contacts":
                    inquiry_id = uuid4()
                    with (
                        Session(connection, join_transaction_mode="create_savepoint") as session,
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
