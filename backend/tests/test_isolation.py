"""Safeguards that keep the tests away from development data and from real recipients."""

import os
import subprocess
import sys
from pathlib import Path

import httpx2
import pytest
from conftest import dedicated_test_url
from sqlalchemy import make_url

from app.config import EmailSettings
from app.services.emails import Email, ResendSender

BACKEND = Path(__file__).parents[1]


def test_backend_tests_use_a_dedicated_local_database(engine):
    assert engine.url.database.endswith("_test")
    url = make_url("postgresql+psycopg://doelys@db:5432/doelys")
    assert dedicated_test_url(url).database == "doelys_test"
    for host in ["db.example.com", "10.0.0.5"]:
        with pytest.raises(RuntimeError, match="local database server"):
            dedicated_test_url(url.set(host=host))


def test_backend_tests_cannot_send_real_emails():
    assert EmailSettings(notification_email="team@example.com").email_backend == "log"
    email = Email(to="ada@example.com", reply_to="team@example.com", subject="S", text="T")
    with pytest.raises(RuntimeError, match=r"may not reach api\.resend\.com"):
        ResendSender("test-key", "no-reply@example.com").send(email, "key")
    with pytest.raises(RuntimeError, match="may not reach"), httpx2.Client() as client:
        client.get("https://example.com")


@pytest.mark.parametrize(
    ("database_url", "token", "allowed"),
    [
        # The development database, as compose.yaml configures it.
        ("postgresql+psycopg://doelys@db:5432/doelys", "development-only", "1"),
        ("postgresql+psycopg://doelys@db:5432/doelys", "test-only", "1"),
        ("postgresql+psycopg://doelys@db.example.com:5432/doelys_e2e", "test-only", "1"),
        ("postgresql+psycopg://doelys@db:5432/doelys_e2e", "test-only", ""),
    ],
)
def test_browser_fixtures_refuse_any_database_but_the_test_stack(database_url, token, allowed):
    """The guard stops the script before it opens any connection."""
    environment = os.environ | {
        "DATABASE_URL": database_url,
        "API_TOKEN": token,
        "DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS": allowed,
        "PYTHONPATH": str(BACKEND),
    }
    result = subprocess.run(  # noqa: S603 - fixed local script and interpreter
        [sys.executable, str(BACKEND / "tests" / "admin_browser_accounts.py")],
        capture_output=True,
        text=True,
        env=environment,
        cwd=BACKEND,
        timeout=60,
        check=False,
    )
    assert result.returncode == 1
    assert "restricted to the disposable test stack" in result.stderr
    assert result.stdout == ""
