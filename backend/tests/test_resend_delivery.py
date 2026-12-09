"""Provider contract scenarios, using mock HTTP and the disposable PostgreSQL database only."""

import json
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import httpx2
import pytest
from pydantic import ValidationError
from sqlalchemy import select, text, update
from sqlalchemy.orm import Session
from test_email_events import SECRET, event, signed
from test_worker import TEAM, FakeSender, drain, emails, make_due

from app.config import DEFAULT_SENDERS, EmailSettings
from app.models import EmailEvent, EmailTransportState, OutboxEmail
from app.services import email_budget, email_events
from app.services.emails import (
    Email,
    PermanentEmailError,
    ResendSender,
    TransientEmailError,
    create_sender,
)
from app.worker import DISPATCH_WINDOW, process_next, retry_failed

EMAIL = Email(
    to="test@example.com",
    reply_to="contact@doelys.com",
    subject="Test",
    text="Text",
    html="<p>Text</p>",
    sender=DEFAULT_SENDERS["contact"],
)


@pytest.fixture
def inquiry(client, payload):
    return client.post("/v1/inquiries", json=payload).json()


def settings(**values):
    return EmailSettings(
        _env_file=None,
        notification_email=TEAM,
        resend_transactional_api_key="transactional-test-only",
        resend_editorial_api_key="editorial-test-only",
        resend_daily_budget=10,
        resend_monthly_budget=20,
        **values,
    )


def test_factory_uses_two_distinct_restricted_keys_for_the_correct_domains():
    requests = []
    sender = create_sender(settings(email_backend="resend"))
    sender.close()
    sender._client = httpx2.Client(
        base_url="https://api.resend.com",
        transport=httpx2.MockTransport(
            lambda r: requests.append(r) or httpx2.Response(200, json={"id": "test-id"})
        ),
    )
    for channel in DEFAULT_SENDERS:
        sender.send(replace(EMAIL, sender=DEFAULT_SENDERS[channel]), channel)
    assert [r.headers["authorization"] for r in requests] == [
        "Bearer transactional-test-only"
    ] * 4 + ["Bearer editorial-test-only"]
    body = json.loads(requests[0].content)
    assert body["html"] == EMAIL.html and body["text"] == EMAIL.text
    assert body["reply_to"] == EMAIL.reply_to and body["from"] == EMAIL.sender
    with pytest.raises(PermanentEmailError):
        sender.send(replace(EMAIL, sender="other@restovaer.com"), "wrong-domain")
    assert len(requests) == 5
    sender.close()


@pytest.mark.parametrize(
    "override",
    [
        {"resend_editorial_api_key": None},
        {"resend_editorial_api_key": "transactional-test-only"},
        {"resend_daily_budget": 0},
        {"resend_monthly_budget": 0},
        {"email_from_newsletter": "DOELYS <newsletter@notifications.doelys.com>"},
        {"email_from_contact": "DOELYS <contact@restovaer.com>"},
    ],
)
def test_real_transport_requires_keys_domains_and_explicit_budget(override):
    values = settings().model_dump() | {"email_backend": "resend"} | override
    with pytest.raises(ValidationError):
        EmailSettings(_env_file=None, **values)


@pytest.mark.parametrize(
    "status,body,error",
    [
        (400, {"message": "private@example.com secret"}, PermanentEmailError),
        (401, {}, PermanentEmailError),
        (403, {}, PermanentEmailError),
        (409, {"name": "invalid_idempotent_request"}, PermanentEmailError),
        (409, {"name": "concurrent_idempotent_requests"}, TransientEmailError),
        (408, {}, TransientEmailError),
        (503, {"message": "private@example.com"}, TransientEmailError),
        (200, {}, TransientEmailError),
        (200, {"id": None}, TransientEmailError),
        (200, [], TransientEmailError),
    ],
)
def test_error_classification_never_retains_provider_bodies(status, body, error, caplog):
    sender = ResendSender(
        "test-key", EMAIL.sender, httpx2.MockTransport(lambda _: httpx2.Response(status, json=body))
    )
    with pytest.raises(error) as failure:
        sender.send(EMAIL, "test-key")
    assert "private@example.com" not in str(failure.value) + caplog.text
    assert "secret" not in str(failure.value) + caplog.text
    sender.close()


def test_timeout_after_acceptance_replays_exactly_the_same_payload_and_key(engine, inquiry):
    requests = []

    def respond(request):
        requests.append(request)
        if len(requests) <= 2:
            raise httpx2.ReadTimeout("private response / credential", request=request)
        return httpx2.Response(200, json={"id": "provider-" + request.headers["idempotency-key"]})

    sender = ResendSender("test-key", EMAIL.sender, httpx2.MockTransport(respond))
    drain(engine, sender)
    assert {row.status for row in emails(engine)} == {"pending"}
    assert all(row.dispatch_payload and row.dispatch_started_at for row in emails(engine))
    make_due(engine)
    # Even an operator changing the routing must not change an already attempted request.
    while process_next(engine, sender, "different@example.com"):
        pass
    assert {row.status for row in emails(engine)} == {"sent"}
    assert all(row.dispatch_payload is None for row in emails(engine))
    original = {r.headers["idempotency-key"]: r.content for r in requests[:2]}
    assert all(original[r.headers["idempotency-key"]] == r.content for r in requests[2:])


def test_checkpoint_survives_a_crash_after_provider_acceptance(engine, inquiry):
    class ProcessCrash(BaseException):
        pass

    class CrashSender(FakeSender):
        def send(self, email, idempotency_key):
            self.sent.append((email, idempotency_key))
            raise ProcessCrash

    sender = CrashSender()
    with pytest.raises(ProcessCrash):
        process_next(engine, sender, TEAM)
    with Session(engine) as session:
        row = session.scalar(
            select(OutboxEmail).where(OutboxEmail.dispatch_started_at.is_not(None))
        )
        assert row.dispatch_payload and row.status == "pending" and row.attempts == 0
        assert row.next_attempt_at > datetime.now(UTC)
    make_due(engine)
    recovered = FakeSender()
    drain(engine, recovered)
    email, key = sender.sent[0]
    assert (email, key) in recovered.sent


@pytest.mark.parametrize(
    "age,expected",
    [
        (DISPATCH_WINDOW - timedelta(seconds=2), "sent"),
        (DISPATCH_WINDOW + timedelta(seconds=1), "failed"),
    ],
)
def test_elapsed_window_including_restarts_and_manual_retries(engine, inquiry, age, expected):
    drain(engine, FakeSender(RuntimeError("uncertain")))
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(dispatch_started_at=datetime.now(UTC) - age))
    make_due(engine)
    sender = FakeSender()
    drain(engine, sender)
    assert {row.status for row in emails(engine)} == {expected}
    if expected == "failed":
        assert not sender.sent
        assert retry_failed(engine) == 0


def test_permanent_rejections_are_not_requeued(engine, inquiry):
    drain(engine, FakeSender(PermanentEmailError("rejected")))
    assert {row.status for row in emails(engine)} == {"failed"}
    assert all(row.dispatch_payload is None and row.secret is None for row in emails(engine))
    assert retry_failed(engine) == 0


def test_budget_is_persistent_shared_and_resets_at_utc_boundaries(engine):
    config = settings().model_copy(update={"resend_daily_budget": 2, "resend_monthly_budget": 3})
    start = datetime(2026, 12, 30, 23, 59, tzinfo=UTC)
    with Session(engine) as session, session.begin():
        assert email_budget.reserve(session, config, start) == 0
        assert email_budget.reserve(session, config, start + timedelta(milliseconds=500)) == 0.5
    with Session(engine) as session, session.begin():
        assert email_budget.reserve(session, config, start + timedelta(seconds=1)) == 0
        assert email_budget.reserve(session, config, start + timedelta(seconds=2)) == 58
    with Session(engine) as session, session.begin():
        tomorrow = start + timedelta(days=1)
        assert email_budget.reserve(session, config, tomorrow) == 0
        assert email_budget.reserve(session, config, tomorrow + timedelta(seconds=1)) == 59
        assert email_budget.reserve(session, config, datetime(2027, 1, 1, tzinfo=UTC)) == 0


def test_provider_cooldown_blocks_both_channels_after_worker_restart(engine, inquiry):
    sender = ResendSender(
        "test-key",
        EMAIL.sender,
        httpx2.MockTransport(
            lambda _: httpx2.Response(429, headers={"retry-after": "60"}, json={})
        ),
        policy=settings(),
    )
    assert process_next(engine, sender, TEAM).pause == 60
    new_worker = ResendSender(
        "test-key",
        EMAIL.sender,
        httpx2.MockTransport(lambda _: pytest.fail("Cooldown must block HTTP")),
        policy=settings(),
    )
    assert process_next(engine, new_worker, TEAM).pause > 55
    assert sum(row.attempts for row in emails(engine)) == 0
    with Session(engine) as session:
        assert session.get(EmailTransportState, "resend").daily_requests == 1


def test_early_webhook_is_reconciled_without_its_personal_payload(engine, inquiry):
    def respond(request):
        provider_id = "early-" + request.headers["idempotency-key"]
        body = event("email.failed", provider_id)
        with Session(engine) as session:
            email_events.receive(session, SECRET, signed(body, "msg_" + provider_id), body)
        return httpx2.Response(200, json={"id": provider_id})

    sender = ResendSender("test-key", EMAIL.sender, httpx2.MockTransport(respond))
    drain(engine, sender)
    assert {row.status for row in emails(engine)} == {"sent"}
    assert {row.delivery_state for row in emails(engine)} == {"failed"}
    with Session(engine) as session:
        assert all(row.outbox_id is not None for row in session.scalars(select(EmailEvent)))


def test_invalid_webhook_secret_and_non_ascii_signature_fail_closed():
    body = event("email.delivered")
    for secret in ("whsec_", "whsec_invalid", "whsec_" + "a" * 4):
        with pytest.raises(email_events.EventError):
            email_events.verify(secret, signed(body), body)
    with pytest.raises(email_events.EventError):
        email_events.verify(SECRET, signed(body) | {"svix-signature": "v1,é"}, body)


def test_invalid_real_configuration_does_not_print_api_keys():
    values = settings().model_dump() | {"email_backend": "resend", "resend_daily_budget": 0}
    with pytest.raises(ValidationError) as failure:
        EmailSettings(_env_file=None, **values)
    assert "transactional-test-only" not in str(failure.value)
    assert "editorial-test-only" not in str(failure.value)


@pytest.mark.parametrize("code", ["daily_quota_exceeded", "monthly_quota_exceeded"])
def test_quota_exhaustion_waits_for_the_utc_reset(code):
    from app.services.emails import RateLimitedError

    now = datetime.now(UTC)
    reset = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    if code.startswith("monthly"):
        reset = (now.replace(day=28) + timedelta(days=4)).replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )
    sender = ResendSender(
        "test-key",
        EMAIL.sender,
        httpx2.MockTransport(lambda _: httpx2.Response(429, json={"name": code})),
    )
    with pytest.raises(RateLimitedError) as failure:
        sender.send(EMAIL, "test-quota")
    assert abs(failure.value.retry_after - (reset - now).total_seconds()) < 2


def test_success_headers_defer_the_whole_worker_pool(engine, inquiry):
    sender = ResendSender(
        "test-key",
        EMAIL.sender,
        httpx2.MockTransport(
            lambda _: httpx2.Response(
                200,
                headers={"ratelimit-remaining": "0", "ratelimit-reset": "45"},
                json={"id": "provider-limited"},
            )
        ),
        policy=settings(),
    )
    assert process_next(engine, sender, TEAM)
    assert process_next(engine, sender, TEAM).pause > 40


def test_retry_limit_also_applies_to_legacy_pending_real_sends(engine, inquiry):
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(attempts=1))
    sender = ResendSender(
        "test-key",
        EMAIL.sender,
        httpx2.MockTransport(lambda _: pytest.fail("Legacy send needs reconciliation")),
    )
    drain(engine, sender)
    assert {row.last_error for row in emails(engine)} == {"LegacyDispatchNeedsReview"}
    assert retry_failed(engine) == 0


def test_manual_retry_cannot_erase_the_evidence_of_a_legacy_send(engine, inquiry):
    with Session(engine) as session, session.begin():
        session.execute(
            update(OutboxEmail).values(status="failed", attempts=3, last_error="RuntimeError")
        )
    assert retry_failed(engine) == 0
    assert all(row.status == "failed" and row.attempts == 3 for row in emails(engine))


def test_additive_migration_preserves_existing_outbox_and_inquiry(engine, inquiry, alembic_config):
    from alembic import command

    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration verification requires an isolated test database")
    queries = {
        "inquiries": text("SELECT to_jsonb(row) FROM inquiries row ORDER BY id"),
        "outbox_emails": text("SELECT to_jsonb(row) FROM outbox_emails row ORDER BY id"),
    }
    command.downgrade(alembic_config, "0013")
    with engine.connect() as connection:
        before = {
            table: connection.execute(query).scalars().all() for table, query in queries.items()
        }
    try:
        command.upgrade(alembic_config, "head")
        with engine.connect() as connection:
            for table, rows in before.items():
                after = connection.execute(queries[table]).scalars().all()
                assert len(after) == len(rows)
                assert [
                    {key: value for key, value in row.items() if key in rows[index]}
                    for index, row in enumerate(after)
                ] == rows
            assert connection.scalar(text("SELECT count(*) FROM email_transport_state")) == 0
    finally:
        command.upgrade(alembic_config, "head")
