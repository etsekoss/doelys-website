import json

import httpx2
import pytest
from pydantic import ValidationError

from app.config import EmailSettings
from app.services.emails import Email, LogSender, ResendSender, create_sender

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


def test_sending_is_simulated_by_default(monkeypatch):
    monkeypatch.delenv("EMAIL_BACKEND", raising=False)
    settings = EmailSettings(_env_file=None, notification_email="team@example.com")

    assert isinstance(create_sender(settings), LogSender)


def test_resend_requires_its_configuration(monkeypatch):
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    with pytest.raises(ValidationError, match="RESEND_API_KEY"):
        EmailSettings(_env_file=None, notification_email="team@example.com", email_backend="resend")
