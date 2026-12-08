from datetime import timedelta

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import DEFAULT_SENDERS
from app.models import OutboxEmail
from app.worker import MAX_ATTEMPTS, process_next, retry_delay, retry_failed

TEAM = "team@example.com"


class FakeSender:
    def __init__(self, error=None):
        self.error = error
        self.sent = []

    def send(self, email, idempotency_key):
        self.sent.append((email, idempotency_key))
        if self.error:
            raise self.error
        return f"provider-{idempotency_key}"


def drain(engine, sender):
    while process_next(engine, sender, TEAM):
        pass


def make_due(engine):
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(next_attempt_at=func.now()))


def emails(engine):
    with Session(engine) as session:
        return session.scalars(select(OutboxEmail)).all()


@pytest.fixture
def inquiry(client, payload):
    return client.post("/v1/inquiries", json=payload).json()


def test_notifies_the_team_and_acknowledges_the_customer(engine, inquiry, payload):
    sender = FakeSender()
    drain(engine, sender)

    sent = {email.to: email for email, _ in sender.sent}
    assert set(sent) == {TEAM, payload["email"]}
    notification, acknowledgement = sent[TEAM], sent[payload["email"]]
    # Each email leaves from its sending address; replies go to the professional mailbox.
    assert notification.sender == DEFAULT_SENDERS["system"]
    assert acknowledgement.sender == DEFAULT_SENDERS["contact"]
    assert notification.reply_to == acknowledgement.reply_to == "contact@doelys.com"
    assert notification.subject == "Nouvelle demande de contact"
    assert acknowledgement.subject == "Votre demande"
    # The notification links to the authenticated file; address and message stay there.
    assert f"/fr/admin/inquiries/{inquiry['id']}" in notification.text
    assert payload["name"] in notification.text
    for body in (notification.text, notification.html, acknowledgement.text, acknowledgement.html):
        assert payload["message"] not in body
    assert payload["email"] not in notification.text + notification.html
    # Only a name that looks like a name greets the customer; no other submitted text.
    assert acknowledgement.text.startswith(f"Bonjour {payload['name']},")
    for email in emails(engine):
        assert (email.status, email.attempts) == ("sent", 1)
        assert email.provider_id == f"provider-{email.id}"
        assert email.sent_at


def test_acknowledges_in_the_language_of_the_inquiry(client, engine, payload):
    client.post("/v1/inquiries", json=payload | {"locale": "en"})
    sender = FakeSender()
    drain(engine, sender)

    assert "Your enquiry" in {email.subject for email, _ in sender.sent}


def test_retries_later_with_the_same_key(engine, inquiry):
    failing = FakeSender(RuntimeError("Resend 503"))
    drain(engine, failing)

    assert len(failing.sent) == 2  # Each email is tried once: one failure blocks nothing.
    for email in emails(engine):
        assert (email.status, email.attempts) == ("pending", 1)
        assert email.last_error == "RuntimeError"

    make_due(engine)
    working = FakeSender()
    drain(engine, working)
    assert {key for _, key in working.sent} == {key for _, key in failing.sent}
    assert {email.status for email in emails(engine)} == {"sent"}


def test_gives_up_after_the_last_attempt_until_asked_to_retry(engine, inquiry):
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(attempts=MAX_ATTEMPTS - 1))
    drain(engine, FakeSender(RuntimeError("Resend 503")))
    assert {email.status for email in emails(engine)} == {"failed"}

    assert retry_failed(engine) == 2
    drain(engine, FakeSender())
    assert {email.status for email in emails(engine)} == {"sent"}


def test_two_workers_never_send_the_same_email(engine, inquiry):
    other = FakeSender()

    class SenderWithConcurrentWorker(FakeSender):
        def send(self, email, idempotency_key):
            drain(engine, other)  # Another worker runs while this email is being sent.
            return super().send(email, idempotency_key)

    sender = SenderWithConcurrentWorker()
    drain(engine, sender)

    assert (len(sender.sent), len(other.sent)) == (1, 1)
    assert sender.sent[0][1] != other.sent[0][1]


def test_retries_end_before_resend_forgets_idempotency_keys():
    total = sum((retry_delay(n) for n in range(1, MAX_ATTEMPTS)), timedelta())
    assert timedelta(hours=12) < total < timedelta(hours=24)
