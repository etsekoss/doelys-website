import os

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text

from app.config import DatabaseSettings
from app.db import get_engine
from app.main import app

os.environ |= {
    "API_TOKEN": "test-token",
    "MAX_INQUIRIES_PER_HOUR": "5",
    "NEWSLETTER_SIGNUPS_PER_HOUR": "5",
    "PUBLIC_SITE_URL": "http://localhost:3000",
}


@pytest.fixture(scope="session")
def alembic_config():
    return Config(toml_file="pyproject.toml")


@pytest.fixture(scope="session")
def migrated_engine(alembic_config):
    """Recreate a dedicated "<database>_test" database through the real migrations."""
    url = make_url(DatabaseSettings().database_url)
    test_url = url.set(database=f"{url.database}_test")
    admin = create_engine(url, isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        connection.execute(text(f'DROP DATABASE IF EXISTS "{test_url.database}" WITH (FORCE)'))
        connection.execute(text(f'CREATE DATABASE "{test_url.database}"'))
    admin.dispose()

    os.environ["DATABASE_URL"] = test_url.render_as_string(hide_password=False)
    get_engine.cache_clear()
    command.upgrade(alembic_config, "head")
    yield get_engine()
    get_engine().dispose()


@pytest.fixture
def engine(migrated_engine):
    with migrated_engine.begin() as connection:
        connection.execute(text("TRUNCATE job_applications, application_attempts CASCADE"))
        connection.execute(text("TRUNCATE job_offers CASCADE"))
        connection.execute(
            text("UPDATE career_settings SET spontaneous_enabled = false, revision = 1")
        )
        connection.execute(text("TRUNCATE inquiries CASCADE"))
        connection.execute(
            text(
                "TRUNCATE publications, editorial_authors, "
                "editorial_categories, editorial_media CASCADE"
            )
        )
        connection.execute(
            text("TRUNCATE admin_users, admin_login_buckets, admin_audit_events CASCADE")
        )
        connection.execute(
            text(
                "TRUNCATE newsletter_subscribers, newsletter_attempts, "
                "newsletter_campaigns, outbox_emails, email_events CASCADE"
            )
        )
    return migrated_engine


@pytest.fixture
def client(engine):
    headers = {"Authorization": "Bearer test-token", "X-Client-IP": "192.0.2.1"}
    with TestClient(app, raise_server_exceptions=False, headers=headers) as test_client:
        yield test_client


@pytest.fixture
def payload():
    return {
        "locale": "fr",
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "message": "Nous souhaitons moderniser notre plateforme.",
    }
