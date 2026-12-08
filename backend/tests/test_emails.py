import json
import os
import stat
import time
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

import httpx2
import pytest
from pydantic import ValidationError

from app.config import DEFAULT_REPLIES, DEFAULT_SENDERS, EmailSettings
from app.services.emails import (
    CaptureSender,
    Email,
    LogSender,
    RateLimitedError,
    ResendSender,
    Routing,
    create_sender,
)
from app.services.newsletter_render import render_confirmation

EMAIL = Email(to="ada@example.com", reply_to="team@example.com", subject="Sujet", text="Texte")


def test_resend_request():
    requests = []

    def respond(request):
        requests.append(request)
        return httpx2.Response(200, json={"id": "email-1"})

    sender = ResendSender(
        "test-key", "DOELYS <no-reply@example.com>", httpx2.MockTransport(respond)
    )

    assert sender.send(EMAIL, idempotency_key="key-1") == "email-1"
    [request] = requests
    assert str(request.url) == "https://api.resend.com/emails"
    assert request.headers["Authorization"] == "Bearer test-key"
    assert request.headers["Idempotency-Key"] == "key-1"
    assert json.loads(request.content) == {
        "from": "DOELYS <no-reply@example.com>",
        "to": ["ada@example.com"],
        "reply_to": "team@example.com",
        "subject": "Sujet",
        "text": "Texte",
    }


def test_resend_error_is_raised():
    transport = httpx2.MockTransport(lambda _: httpx2.Response(429, json={"name": "rate_limit"}))

    with pytest.raises(RuntimeError, match="Resend 429"):
        ResendSender("test-key", "no-reply@example.com", transport).send(EMAIL, "key-1")


@pytest.mark.parametrize("status", [200, 429, 503])
def test_transport_against_a_local_http_server(status):
    received = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            received.append((self.path, self.headers["Idempotency-Key"], body))
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Retry-After", "2")
            self.end_headers()
            self.wfile.write(b'{"id":"local-only"}')

        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        sender = ResendSender("test-key", "no-reply@example.com")
        # Override the test client's address only: the production transport is never activated.
        sender._client.base_url = f"http://127.0.0.1:{server.server_port}"
        try:
            if status == 200:
                assert sender.send(EMAIL, "local-key") == "local-only"
            elif status == 429:
                with pytest.raises(RateLimitedError) as error:
                    sender.send(EMAIL, "local-key")
                assert error.value.retry_after == 2
            else:
                with pytest.raises(RuntimeError, match="Resend 503"):
                    sender.send(EMAIL, "local-key")
        finally:
            sender._client.close()
            server.shutdown()
            thread.join(timeout=2)
    assert received == [
        (
            "/emails",
            "local-key",
            {
                "from": "no-reply@example.com",
                "to": [EMAIL.to],
                "reply_to": EMAIL.reply_to,
                "subject": EMAIL.subject,
                "text": EMAIL.text,
            },
        )
    ]


def test_sending_is_simulated_by_default(monkeypatch):
    monkeypatch.delenv("EMAIL_BACKEND", raising=False)
    settings = EmailSettings(_env_file=None, notification_email="team@example.com")

    assert isinstance(create_sender(settings), LogSender)


def test_resend_requires_its_configuration(monkeypatch):
    monkeypatch.delenv("RESEND_TRANSACTIONAL_API_KEY", raising=False)
    with pytest.raises(ValidationError, match="RESEND_TRANSACTIONAL_API_KEY"):
        EmailSettings(_env_file=None, notification_email="team@example.com", email_backend="resend")


def test_resend_sends_html_and_list_headers():
    requests = []

    def respond(request):
        requests.append(request)
        return httpx2.Response(200, json={"id": "email-2"})

    email = Email(
        to="ada@example.com",
        reply_to="team@example.com",
        subject="Sujet",
        text="Texte",
        html="<p>Texte</p>",
        headers={"List-Unsubscribe": "<https://example.com/u>"},
    )
    ResendSender("test-key", "no-reply@example.com", httpx2.MockTransport(respond)).send(
        email, "key-2"
    )
    body = json.loads(requests[0].content)
    assert body["html"] == "<p>Texte</p>"
    assert body["headers"] == {"List-Unsubscribe": "<https://example.com/u>"}


@pytest.mark.parametrize(
    ("value", "expected"),
    [("12", 12.0), ("0", 1.0), ("x", 1.0), ("9999", 9999.0), ("nan", 1.0), ("inf", 1.0)],
)
def test_resend_rate_limit_tells_when_to_retry(value, expected):
    transport = httpx2.MockTransport(
        lambda _: httpx2.Response(429, headers={"Retry-After": value}, json={})
    )
    with pytest.raises(RateLimitedError) as error:
        ResendSender("test-key", "no-reply@example.com", transport).send(EMAIL, "key-1")
    assert error.value.retry_after == expected


def test_capture_writes_private_messages_and_purges_old_ones(tmp_path, engine, monkeypatch):
    monkeypatch.setenv("RETENTION_PURGE_ENABLED", "true")
    unsubscribe = "<http://localhost:3000/fr/newsletter/one-click?token=" + "u" * 43 + ">"
    old = tmp_path / "1-00000000-0000-0000-0000-000000000001.eml"
    old.write_bytes(b"old")
    os.utime(old, (time.time() - 25 * 3600,) * 2)
    email = Email(
        to="ada@example.com",
        reply_to="team@example.com",
        subject="Confirmez",
        text="Lien : https://example.com/c?token=abc",
        html="<a href='https://example.com/c?token=abc'>Confirmer</a>",
        headers={
            "List-Unsubscribe": unsubscribe,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
    )

    assert CaptureSender(tmp_path).send(email, "key-3") == "simulated-key-3"
    assert old.exists()  # Sending never performs an implicit destructive cleanup.
    CaptureSender(tmp_path).purge()
    [path] = tmp_path.glob("*.eml")
    if os.name == "posix":
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
    message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
    assert message["To"] == "ada@example.com"
    assert message["X-Doelys-Outbox"] == "key-3"
    assert message["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    assert f"List-Unsubscribe: {unsubscribe}\r\n".encode() in path.read_bytes()
    assert "token=abc" in message.get_body(("plain",)).get_content()
    assert "Confirmer" in message.get_body(("html",)).get_content()


def test_capture_is_only_for_simulated_sending(monkeypatch, tmp_path):
    monkeypatch.delenv("EMAIL_BACKEND", raising=False)
    settings = EmailSettings(
        _env_file=None, notification_email="team@example.com", email_capture_dir=tmp_path
    )
    assert isinstance(create_sender(settings), CaptureSender)
    with pytest.raises(ValidationError, match="EMAIL_CAPTURE_DIR"):
        EmailSettings(
            _env_file=None,
            notification_email="team@example.com",
            email_backend="resend",
            resend_transactional_api_key="test-transactional-key",
            resend_editorial_api_key="test-editorial-key",
            resend_daily_budget=100,
            resend_monthly_budget=1000,
            email_capture_dir=tmp_path,
        )


def test_confirmation_email_holds_the_link_in_both_formats():
    url = "http://localhost:3000/en/newsletter/confirmation?token=" + "t" * 43
    rendered = render_confirmation("en", url)
    assert rendered.subject == "Confirm your subscription"
    assert f'href="{url}"' in rendered.html
    assert f"Confirm my subscription: {url}" in rendered.text
    # The stated validity is the real lifetime of the link.
    assert "This link is valid for 48 hours." in rendered.text
    assert "Confirmer mon abonnement :" in render_confirmation("fr", url).text


def test_capture_shows_the_configured_sender_and_marks_the_simulation(tmp_path):
    email = Email(
        to="ada@example.com",
        reply_to="contact@doelys.com",
        subject="Votre demande",
        text="Bonjour,",
        sender=DEFAULT_SENDERS["contact"],
    )
    CaptureSender(tmp_path).send(email, "key-4")
    [path] = tmp_path.glob("*.eml")
    message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
    assert message["From"] == "DOELYS <contact@notifications.doelys.com>"
    assert message["Reply-To"] == "contact@doelys.com"
    assert message["X-Doelys-Simulated"] == "1"


def test_resend_uses_the_sender_of_each_email():
    requests = []

    def respond(request):
        requests.append(json.loads(request.content))
        return httpx2.Response(200, json={"id": "email-3"})

    sender = ResendSender("test-key", "fallback@example.com", httpx2.MockTransport(respond))
    sender.send(Email(**{**EMAIL.__dict__, "sender": DEFAULT_SENDERS["newsletter"]}), "key-5")
    sender.send(EMAIL, "key-6")
    assert [request["from"] for request in requests] == [
        "DOELYS <newsletter@news.doelys.com>",
        "fallback@example.com",
    ]


@pytest.mark.parametrize("field", ["to", "reply_to", "subject", "sender"])
def test_header_values_cannot_contain_line_breaks(field):
    values = {
        "to": "ada@example.com",
        "reply_to": "contact@doelys.com",
        "subject": "Votre demande",
        "text": "Bonjour,",
        "sender": "DOELYS <contact@notifications.doelys.com>",
    }
    injection = "\r\nBcc: victim@example.com"
    values[field] += injection
    with pytest.raises(ValueError, match="single line"):
        Email(**values)
    with pytest.raises(ValueError, match="single line"):
        headers = {"X-Test": "a" + injection}
        Email(**{**values, field: "ok@example.com", "headers": headers})


@pytest.mark.parametrize(
    "value",
    [
        "DOELYS <contact@notifications.doelys.com>\r\nBcc: victim@example.com",
        "DOELYS",
        "DOELYS <not-an-address>",
    ],
)
def test_sender_addresses_are_validated(value):
    with pytest.raises(ValidationError):
        EmailSettings(
            _env_file=None, notification_email="team@example.com", email_from_contact=value
        )


def test_senders_and_reply_mailboxes_are_configurable():
    settings = EmailSettings(
        _env_file=None,
        notification_email="team@example.com",
        email_from_newsletter="Lettre DOELYS <lettre@news.example.com>",
        email_reply_to_recruitment="jobs@example.com",
    )
    routing = Routing.from_settings(settings)
    assert routing.senders == DEFAULT_SENDERS | {
        "newsletter": "Lettre DOELYS <lettre@news.example.com>"
    }
    assert routing.contact_reply_to == DEFAULT_REPLIES["contact"] == "contact@doelys.com"
    assert routing.recruitment_reply_to == "jobs@example.com"
    assert routing.recruitment_email == "team@example.com"
    # Sending addresses never receive replies: they belong to the sending subdomains only.
    for sender in DEFAULT_SENDERS.values():
        assert sender.split("@")[1].rstrip(">") in {"notifications.doelys.com", "news.doelys.com"}
    assert set(DEFAULT_REPLIES.values()) == {"contact@doelys.com", "recrutement@doelys.com"}
