"""Synthetic retention thresholds, protected data, simulation and resumable erasure."""

import logging
import os
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_applications import payload as payload
from test_applications import private_storage as private_storage
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_careers import admin as admin
from test_careers import offer as offer
from test_recruitment import application as application
from test_recruitment import erase as request_erase
from test_recruitment import status

from app.access_logging import DailyAccessHandler
from app.config import RetentionSettings
from app.models import (
    AdminAuditEvent,
    AdminSession,
    AdminUser,
    ApplicationNote,
    ApplicationStatusEvent,
    EmailEvent,
    Inquiry,
    JobApplication,
    NewsletterExclusion,
    NewsletterSubscriber,
    OutboxEmail,
    RetentionHold,
)
from app.services import application_files as files
from app.services import newsletter
from app.services.retention import months_after, months_before, run

NOW = datetime(2026, 12, 8, 12, tzinfo=UTC)
MICROSECOND = timedelta(microseconds=1)


def policy(**values):
    return RetentionSettings(_env_file=None, retention_purge_enabled=True, **values)


def contact(**values):
    return Inquiry(
        kind="contact",
        locale="fr",
        name="Synthetic",
        email="synthetic@example.com",
        message="Synthetic message",
        client_hash="synthetic",
        **values,
    )


def test_calendar_months_and_policy_defaults():
    assert months_after(datetime(2024, 2, 29, tzinfo=UTC), 12) == datetime(2025, 2, 28, tzinfo=UTC)
    assert months_before(datetime(2024, 2, 29, tzinfo=UTC), 12) == datetime(2023, 2, 28, tzinfo=UTC)
    assert months_before(datetime(2026, 3, 31, tzinfo=UTC), 1) == datetime(2026, 2, 28, tzinfo=UTC)
    defaults = RetentionSettings(_env_file=None)
    assert not defaults.retention_purge_enabled
    assert (
        defaults.retention_contact_months,
        defaults.retention_application_months,
        defaults.retention_pending_days,
        defaults.retention_session_days,
        defaults.retention_access_days,
        defaults.retention_audit_months,
        defaults.retention_email_days,
        defaults.retention_capture_hours,
        defaults.retention_backup_days,
    ) == (12, 12, 30, 7, 30, 12, 90, 24, 30)


def test_simulation_thresholds_active_and_held_contacts(engine):
    cutoff = months_before(NOW, 12)
    with Session(engine) as session, session.begin():
        expired = contact(status="closed", closed_at=cutoff - MICROSECOND)
        expired.emails = [OutboxEmail(kind="notification", status="pending")]
        held = contact(status="closed", closed_at=cutoff - timedelta(days=1))
        held_child = contact(status="closed", closed_at=cutoff - timedelta(days=1))
        held_child.emails = [OutboxEmail(kind="notification", status="failed")]
        session.add_all(
            [
                expired,
                held,
                held_child,
                contact(status="closed", closed_at=cutoff),
                contact(status="closed", closed_at=cutoff + MICROSECOND),
                contact(status="new", created_at=cutoff - timedelta(days=1)),
                contact(status="closed"),
            ]
        )
        session.flush()
        expired_id, held_id = expired.id, held.id
        session.add_all(
            [
                RetentionHold(scope="contact", target_id=str(held.id), reference="CASE-1"),
                RetentionHold(
                    scope="email", target_id=str(held_child.emails[0].id), reference="CASE-2"
                ),
            ]
        )
    dry = run(engine, now=NOW, settings=policy(), include_ids=True)
    assert dry["categories"]["contacts"] == {
        "eligible": 1,
        "held": 2,
        "deleted": 0,
        "ids": [str(expired_id)],
    }
    assert dry["categories"]["undated_contacts"] == 1
    with Session(engine) as session:
        assert session.get(Inquiry, expired_id) is not None
        assert session.scalar(select(func.count()).select_from(Inquiry)) == 7
    actual = run(engine, now=NOW, settings=policy(), apply=True)
    assert actual["categories"]["contacts"]["deleted"] == 1
    with Session(engine) as session:
        assert session.get(Inquiry, expired_id) is None
        assert session.get(Inquiry, held_id) is not None
        assert (
            session.scalar(
                select(func.count())
                .select_from(OutboxEmail)
                .where(OutboxEmail.inquiry_id == expired_id)
            )
            == 0
        )
    assert (
        run(engine, now=NOW, settings=policy(), apply=True)["categories"]["contacts"]["deleted"]
        == 0
    )


def test_sessions_effective_end_and_audit_thresholds(engine):
    cutoff = NOW - timedelta(days=7)
    with Session(engine) as session, session.begin():
        user = AdminUser(
            username="synthetic",
            password_hash="inert",  # noqa: S106 - inert fixture, never a valid password hash
            totp_ciphertext="inert",
            role="admin",
        )
        session.add(user)
        session.flush()
        for index, (expires, seen, revoked) in enumerate(
            [
                (cutoff - MICROSECOND, NOW, None),
                (NOW + timedelta(days=1), cutoff - timedelta(minutes=30) - MICROSECOND, None),
                (NOW + timedelta(days=1), NOW, cutoff - MICROSECOND),
                (cutoff, NOW, None),
                (NOW + timedelta(hours=8), NOW, None),
            ]
        ):
            session.add(
                AdminSession(
                    user_id=user.id,
                    token_hash=str(index),
                    csrf_hash=str(index),
                    expires_at=expires,
                    last_seen_at=seen,
                    revoked_at=revoked,
                )
            )
        session.add_all(
            [
                AdminAuditEvent(
                    action="synthetic", created_at=months_before(NOW, 12) - MICROSECOND
                ),
                AdminAuditEvent(action="synthetic", created_at=months_before(NOW, 12)),
            ]
        )
    result = run(engine, now=NOW, apply=True, settings=policy())
    assert result["categories"]["sessions"]["deleted"] == 3
    assert result["categories"]["audit"]["deleted"] == 1
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(AdminUser)) == 1
        assert session.scalar(select(func.count()).select_from(AdminSession)) == 2


def test_transactional_history_preserves_pending_and_held_parents(engine):
    cutoff = NOW - timedelta(days=90)
    with Session(engine) as session, session.begin():
        parent = contact()
        session.add(parent)
        session.flush()
        for kind, state, ended in [
            ("notification", "sent", cutoff - MICROSECOND),
            ("acknowledgement", "failed", cutoff - MICROSECOND),
        ]:
            # Separate inquiries keep the business uniqueness constraints meaningful.
            row = contact()
            row.emails = [OutboxEmail(kind=kind, status=state, completed_at=ended)]
            session.add(row)
        parent.emails = [
            OutboxEmail(kind="notification", status="sent", completed_at=cutoff),
            OutboxEmail(
                kind="acknowledgement", status="pending", completed_at=cutoff - MICROSECOND
            ),
        ]
        protected = contact()
        protected.emails = [
            OutboxEmail(kind="notification", status="failed", completed_at=cutoff - MICROSECOND)
        ]
        session.add(protected)
        session.flush()
        session.add(RetentionHold(scope="contact", target_id=str(protected.id), reference="CASE-3"))
        session.add(
            EmailEvent(
                id="synthetic-event",
                outbox_id=protected.emails[0].id,
                type="email.bounced",
                received_at=cutoff - MICROSECOND,
            )
        )
    result = run(engine, now=NOW, apply=True, settings=policy())
    assert result["categories"]["transactional_emails"]["deleted"] == 2
    assert result["categories"]["transactional_emails"]["held"] == 1
    with Session(engine) as session:
        assert session.get(EmailEvent, "synthetic-event") is not None
        assert session.scalar(select(func.count()).select_from(Inquiry)) == 4
        assert session.scalar(select(func.count()).select_from(OutboxEmail)) == 3


def test_newsletter_minimization_threshold_and_fresh_consent(client, engine):
    with Session(engine) as session, session.begin():
        for email, state, consent in [
            ("active@example.com", "active", NOW - timedelta(days=365)),
            ("edge@example.com", "pending", NOW - timedelta(days=30)),
            ("expired@example.com", "pending", NOW - timedelta(days=30) - MICROSECOND),
            ("unsubscribed@example.com", "unsubscribed", NOW),
            ("blocked@example.com", "suppressed", NOW),
        ]:
            session.add(
                NewsletterSubscriber(
                    email=email,
                    locale="fr",
                    status=state,
                    consent_at=consent,
                    consent_version="synthetic",
                    client_hash="synthetic",
                    suppression_reason="complaint" if state == "suppressed" else None,
                )
            )
    dry = run(engine, now=NOW, settings=policy())
    assert dry["categories"]["newsletter"]["eligible"] == 3
    assert dry["categories"]["newsletter"]["deleted"] == 0
    run(engine, now=NOW, settings=policy(), apply=True)
    with Session(engine) as session:
        assert set(session.scalars(select(NewsletterSubscriber.email))) == {
            "active@example.com",
            "edge@example.com",
        }
        assert session.get(NewsletterExclusion, "unsubscribed@example.com").reason == "unsubscribed"
        assert session.get(NewsletterExclusion, "blocked@example.com").reason == "complaint"
        assert session.get(NewsletterExclusion, "expired@example.com") is None
    from test_newsletter import form

    for email in ("unsubscribed@example.com", "blocked@example.com"):
        assert (
            client.post("/v1/newsletter/subscriptions", json=form(email=email)).status_code == 202
        )
    with Session(engine) as session:
        assert (
            session.scalar(
                select(NewsletterSubscriber).where(
                    NewsletterSubscriber.email == "blocked@example.com"
                )
            )
            is None
        )
        token = session.scalar(select(OutboxEmail.secret))
    assert client.post("/v1/newsletter/confirm", json={"token": token}).json() == {
        "status": "confirmed"
    }
    with Session(engine) as session:
        assert session.get(NewsletterExclusion, "unsubscribed@example.com") is None


def test_rejected_application_basis_hold_erasure_and_retry(
    client, engine, application, admin, monkeypatch
):
    id = UUID(application)
    response = status(client, admin, application, 1, "rejected")
    assert response.status_code == 200
    with Session(engine) as session, session.begin():
        row = session.get(JobApplication, id)
        assert row.closed_at is not None
        row.closed_at = months_before(NOW, 12) - MICROSECOND
        key = row.cv_key
        session.add(ApplicationNote(application_id=id, text="Synthetic note"))
    pending = run(engine, now=NOW, apply=True, settings=policy())
    assert pending["categories"]["applications"]["basis_pending"]
    settings = policy(retention_rejected_basis_reference="APPROVED-CASE-REFERENCE")
    with Session(engine) as session, session.begin():
        hold = RetentionHold(scope="application", target_id=application, reference="LITIGATION-1")
        session.add(hold)
        session.flush()
        hold_id = hold.id
    assert request_erase(client, admin, application, revision=2).json()["code"] == "retention_hold"
    assert (
        run(engine, now=NOW, settings=settings, apply=True)["categories"]["applications"]["held"]
        == 1
    )
    with Session(engine) as session, session.begin():
        session.get(RetentionHold, hold_id).released_at = NOW
    real_remove = files.remove
    monkeypatch.setattr(
        files, "remove", lambda _: (_ for _ in ()).throw(OSError("Synthetic storage failure"))
    )
    with pytest.raises(OSError):
        run(engine, now=NOW, settings=settings, apply=True)
    with Session(engine) as session:
        assert session.get(JobApplication, id).document_state == "deleting"
    monkeypatch.setattr(files, "remove", real_remove)
    assert (
        run(engine, now=NOW, settings=settings, apply=True)["categories"]["applications"]["deleted"]
        == 1
    )
    with Session(engine) as session:
        assert session.get(JobApplication, id) is None
        for model in (ApplicationNote, ApplicationStatusEvent, OutboxEmail):
            assert (
                session.scalar(
                    select(func.count()).select_from(model).where(model.application_id == id)
                )
                == 0
            )
    assert not list(files.settings().application_storage_dir.rglob(f"{key}.pdf"))
    assert (
        run(engine, now=NOW, settings=settings, apply=True)["categories"]["applications"]["deleted"]
        == 0
    )


def test_reopening_clears_contact_and_application_closure(client, engine, application, admin):
    assert status(client, admin, application, 1, "rejected").status_code == 200
    assert status(client, admin, application, 2, "reviewing").status_code == 200
    with Session(engine) as session:
        assert session.get(JobApplication, UUID(application)).closed_at is None
    # Contact endpoint exercises the existing permissions and audit transaction.
    with Session(engine) as session, session.begin():
        row = contact()
        session.add(row)
        session.flush()
        id = row.id
    root = f"/v1/admin/inquiries/{id}/status"
    assert (
        client.patch(
            root, headers=admin, json={"status": "closed", "expected_status": "new"}
        ).status_code
        == 200
    )
    with Session(engine) as session:
        first = session.get(Inquiry, id).closed_at
        assert first is not None
    assert (
        client.patch(
            root, headers=admin, json={"status": "closed", "expected_status": "new"}
        ).status_code
        == 200
    )
    with Session(engine) as session:
        assert session.get(Inquiry, id).closed_at == first
    assert (
        client.patch(
            root, headers=admin, json={"status": "in_progress", "expected_status": "closed"}
        ).status_code
        == 200
    )
    with Session(engine) as session:
        assert session.get(Inquiry, id).closed_at is None


def test_file_retention_dry_run_holds_and_no_unrelated_deletion(engine, tmp_path):
    directory = tmp_path / "captures"
    directory.mkdir()
    logs = tmp_path / "logs"
    logs.mkdir()
    names = [f"1-{uuid4()}.eml" for _ in range(3)]
    for index, name in enumerate(names):
        path = directory / name
        path.write_text("Synthetic")
        when = (NOW - timedelta(hours=25 if index != 2 else 24)).timestamp()
        os.utime(path, (when, when))
    unknown = directory / "unrelated.eml"
    unknown.write_text("Do not delete")
    outside = tmp_path / "outside.eml"
    outside.write_text("Do not delete")
    symlink = directory / f"1-{uuid4()}.eml"
    symlink.symlink_to(outside)
    old_log = logs / "access-2026-11-06.log"
    old_log.write_text("Synthetic")
    current_log = logs / "access-2026-12-08.log"
    current_log.write_text("Synthetic")
    invalid_log = logs / "access-2026-99-99.log"
    invalid_log.write_text("Unrecognized date must stay untouched")
    with Session(engine) as session, session.begin():
        session.add(RetentionHold(scope="capture", target_id=names[1], reference="CAPTURE-HOLD"))
    settings = policy(email_capture_dir=directory, retention_access_log_dir=logs)
    dry = run(engine, now=NOW, settings=settings)
    assert dry["categories"]["captures"] == {"eligible": 1, "held": 1, "deleted": 0}
    assert old_log.exists() and (directory / names[0]).exists()
    run(engine, now=NOW, settings=settings, apply=True)
    assert not old_log.exists() and current_log.exists()
    assert invalid_log.exists()
    assert not (directory / names[0]).exists()
    assert (directory / names[1]).exists() and (directory / names[2]).exists()
    assert unknown.exists() and outside.exists() and symlink.is_symlink()
    assert (
        run(engine, now=NOW, settings=settings, apply=True)["categories"]["captures"]["deleted"]
        == 0
    )


def test_purge_disabled_and_worker_does_not_clean_development(engine):
    with pytest.raises(ValueError, match="disabled"):
        run(engine, apply=True)
    from app.worker import housekeeping

    housekeeping(engine, object())


def test_daily_access_log_has_private_segments_and_escapes_control_characters(tmp_path):
    handler = DailyAccessHandler(tmp_path)
    record = logging.LogRecord(
        "synthetic", logging.INFO, "synthetic", 1, "Synthetic\nforged", (), None
    )
    record.created = NOW.timestamp()
    handler.emit(record)
    path = tmp_path / "access-2026-12-08.log"
    assert path.read_text() == "Synthetic\\nforged\n"
    assert path.stat().st_mode & 0o777 == 0o600


@pytest.mark.parametrize(
    "state,age,expected",
    [
        ("received", 400, 0),
        ("reviewing", 400, 0),
        ("shortlisted", 400, 0),
        ("interview", 400, 0),
        ("selected", 400, 0),
        ("rejected", 364, 0),
        ("rejected", 365, 0),
        ("rejected", 366, 1),
    ],
)
def test_application_status_and_time_boundaries(
    client, engine, application, admin, state, age, expected
):
    id = UUID(application)
    with Session(engine) as session, session.begin():
        row = session.get(JobApplication, id)
        row.status = state
        row.closed_at = NOW - timedelta(days=age)
        key = row.cv_key
    settings = policy(retention_rejected_basis_reference="APPROVED-PURPOSE")
    dry = run(engine, now=NOW, settings=settings)
    assert dry["categories"]["applications"]["eligible"] == expected
    assert files.path_for(key).exists()
    actual = run(engine, now=NOW, settings=settings, apply=True)
    assert actual["categories"]["applications"]["deleted"] == expected
    assert files.path_for(key).exists() is (not expected)


def test_calendar_expiry_is_computed_from_start_not_an_inverse_cutoff(engine):
    closed = datetime(2024, 2, 29, tzinfo=UTC)
    with Session(engine) as session, session.begin():
        row = contact(status="closed", closed_at=closed)
        session.add(row)
    settings = policy()
    deadline = datetime(2025, 2, 28, tzinfo=UTC)
    assert run(engine, now=deadline, settings=settings)["categories"]["contacts"]["eligible"] == 0
    assert (
        run(engine, now=deadline + MICROSECOND, settings=settings, apply=True)["categories"][
            "contacts"
        ]["deleted"]
        == 1
    )


def test_global_hold_and_release_are_idempotent_operator_commands(engine, monkeypatch, capsys):
    from app.retention import main

    with Session(engine) as session, session.begin():
        session.add(contact(status="closed", closed_at=months_before(NOW, 13)))
    args = ["retention", "hold", "--scope", "contact", "--reference", "CASE-42", "--confirm"]
    monkeypatch.setattr("sys.argv", args)
    main()
    import json

    hold_id = json.loads(capsys.readouterr().out)["hold_id"]
    main()
    assert json.loads(capsys.readouterr().out)["hold_id"] == hold_id
    assert (
        run(engine, settings=policy(), now=NOW, apply=True)["categories"]["contacts"]["held"] == 1
    )
    monkeypatch.setattr("sys.argv", ["retention", "release", "--hold-id", hold_id, "--confirm"])
    main()
    main()
    capsys.readouterr()
    assert (
        run(engine, settings=policy(), now=NOW, apply=True)["categories"]["contacts"]["deleted"]
        == 1
    )


def test_cli_default_is_simulation_and_apply_requires_both_opt_ins(engine, monkeypatch, capsys):
    import json

    from app.retention import main

    monkeypatch.setattr("sys.argv", ["retention"])
    main()
    assert json.loads(capsys.readouterr().out)["simulation"]
    for args in (["--apply"], ["--apply", "--confirm"]):
        monkeypatch.setattr("sys.argv", ["retention", "run", *args])
        with pytest.raises(SystemExit) as error:
            main()
        assert error.value.code == 2


def test_manual_newsletter_erasure_honors_holds_and_keeps_only_exclusion(client, engine, admin):
    from test_newsletter import add_subscriber

    id = add_subscriber(engine, email="objection@example.com", status="unsubscribed")
    with Session(engine) as session, session.begin():
        session.add(RetentionHold(scope="subscriber", target_id=str(id), reference="CASE-43"))
    path = f"/v1/admin/newsletter/subscribers/{id}"
    response = client.delete(path, headers=admin)
    assert response.status_code == 409 and response.json()["code"] == "retention_hold"
    with Session(engine) as session, session.begin():
        session.scalar(select(RetentionHold)).released_at = NOW
    assert client.delete(path, headers=admin).status_code == 204
    with Session(engine) as session:
        assert session.get(NewsletterSubscriber, id) is None
        exclusion = session.get(NewsletterExclusion, "objection@example.com")
        assert exclusion.reason == "unsubscribed"
        assert set(exclusion.__table__.columns.keys()) == {"email", "reason", "created_at"}


def test_complaint_replaces_an_existing_unsubscription_exclusion(engine):
    with Session(engine) as session, session.begin():
        subscriber = NewsletterSubscriber(
            email="complaint@example.com",
            locale="fr",
            status="unsubscribed",
            consent_version="synthetic",
            client_hash="synthetic",
        )
        session.add(subscriber)
        session.flush()
        newsletter.remember_exclusion(session, subscriber)
        newsletter.suppress(session, subscriber.id, "complaint")
    with Session(engine) as session:
        assert session.get(NewsletterExclusion, "complaint@example.com").reason == "complaint"


def test_retention_configuration_changes_threshold_without_changing_active_data(engine):
    with Session(engine) as session, session.begin():
        session.add(contact(status="closed", closed_at=months_before(NOW, 6)))
        session.add(contact(status="in_progress", closed_at=months_before(NOW, 24)))
    assert run(engine, now=NOW, settings=policy())["categories"]["contacts"]["eligible"] == 0
    assert (
        run(engine, now=NOW, settings=policy(retention_contact_months=3), apply=True)["categories"][
            "contacts"
        ]["deleted"]
        == 1
    )


def test_worker_purge_failure_does_not_log_personal_data(engine, monkeypatch, caplog):
    from app import worker

    monkeypatch.setenv("RETENTION_PURGE_ENABLED", "true")

    def fail(*args, **kwargs):
        raise OSError("synthetic-private-person@example.com")

    monkeypatch.setattr(worker, "run_retention", fail)
    with caplog.at_level(logging.ERROR):
        worker.housekeeping(engine, object())
    assert "OSError" in caplog.text
    assert "synthetic-private-person@example.com" not in caplog.text


def test_retention_migration_preserves_data_and_does_not_invent_old_closures(
    engine, alembic_config
):
    from alembic import command

    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration checks require the isolated test database")
    sent = NOW - timedelta(days=2)
    with Session(engine) as session, session.begin():
        row = contact(status="closed")
        row.emails = [
            OutboxEmail(kind="notification", status="sent", sent_at=sent),
            OutboxEmail(kind="acknowledgement", status="failed"),
        ]
        session.add(row)
        session.flush()
        id = row.id
    try:
        command.downgrade(alembic_config, "0012")
        command.upgrade(alembic_config, "head")
        with Session(engine) as session:
            row = session.get(Inquiry, id)
            assert row.message == "Synthetic message" and row.status == "closed"
            assert row.closed_at is None
            ended = {email.status: email.completed_at for email in row.emails}
            assert ended == {"sent": sent, "failed": None}
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_parent_legal_hold_protects_corresponding_mail_capture(engine, tmp_path):
    with Session(engine) as session, session.begin():
        row = contact()
        row.emails = [OutboxEmail(kind="notification", status="sent", completed_at=NOW)]
        session.add(row)
        session.flush()
        email_id = row.emails[0].id
        session.add(RetentionHold(scope="contact", target_id=str(row.id), reference="CAPTURE-CASE"))
    path = tmp_path / f"1-{email_id}.eml"
    path.write_text("Synthetic")
    when = (NOW - timedelta(hours=25)).timestamp()
    os.utime(path, (when, when))
    result = run(engine, now=NOW, apply=True, settings=policy(email_capture_dir=tmp_path))
    assert result["categories"]["captures"] == {"eligible": 0, "held": 1, "deleted": 0}
    assert path.exists()


def test_category_hold_does_not_overretain_unrelated_transactional_emails(engine):
    with Session(engine) as session, session.begin():
        row = contact()
        row.emails = [
            OutboxEmail(kind="notification", status="sent", completed_at=NOW - timedelta(days=91))
        ]
        session.add(row)
        session.add(RetentionHold(scope="application", reference="ALL-APPLICATIONS"))
    result = run(engine, now=NOW, apply=True, settings=policy())
    assert result["categories"]["transactional_emails"]["deleted"] == 1
