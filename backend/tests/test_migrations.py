from datetime import UTC, datetime, timedelta

from alembic import command
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    AdminAuditEvent,
    AdminRecoveryCode,
    AdminSession,
    AdminUser,
    Inquiry,
    OutboxEmail,
)


def test_migrations_match_the_models(migrated_engine, alembic_config):
    command.check(alembic_config)


def test_inquiry_migration_preserves_existing_administrator_access(engine, alembic_config):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    with Session(engine) as session, session.begin():
        user = AdminUser(
            username="migration-admin",
            password_hash="test-hash",  # noqa: S106 - inert migration sentinel, not a password
            totp_ciphertext="test-ciphertext",
            role="admin",
            last_totp_counter=12,
        )
        session.add(user)
        session.flush()
        user_id = user.id
        current = AdminSession(
            user_id=user_id,
            token_hash="a" * 64,
            csrf_hash="b" * 64,
            expires_at=datetime.now(UTC) + timedelta(hours=8),
        )
        session.add_all(
            [
                current,
                AdminRecoveryCode(user_id=user_id, code_hash="c" * 64),
                AdminAuditEvent(actor_id=user_id, action="account_created"),
            ]
        )
        session.flush()
        session_id = current.id
    try:
        command.downgrade(alembic_config, "0003")
        command.upgrade(alembic_config, "head")
        with Session(engine) as session:
            user = session.get(AdminUser, user_id)
            assert user.is_active and user.role == "admin" and user.last_totp_counter == 12
            assert user.password_hash == "test-hash"  # noqa: S105 - migration sentinel
            assert user.totp_ciphertext == "test-ciphertext"
            assert session.get(AdminSession, session_id).revoked_at is None
            assert session.scalar(select(AdminRecoveryCode)).used_at is None
            assert session.scalar(select(AdminAuditEvent)).target_id is None
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_admin_migration_preserves_contact_and_email_records(engine, alembic_config):
    # Destructive migration checks are confined to the dedicated test database.
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    with Session(engine) as session, session.begin():
        inquiry = Inquiry(
            kind="contact",
            locale="fr",
            name="Migration test",
            email="migration@example.com",
            message="Preserve this test inquiry",
            client_hash="test-hash",
            emails=[OutboxEmail(kind="notification"), OutboxEmail(kind="acknowledgement")],
        )
        session.add(inquiry)
        session.flush()
        inquiry_id = inquiry.id
        email_ids = {email.id for email in inquiry.emails}
    try:
        command.downgrade(alembic_config, "0002")
        command.upgrade(alembic_config, "head")
        with Session(engine) as session:
            saved = session.get(Inquiry, inquiry_id)
            assert saved.message == "Preserve this test inquiry"
            assert {email.id for email in saved.emails} == email_ids
            assert set(session.scalars(select(OutboxEmail.status))) == {"pending"}
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_editorial_workspace_migration_preserves_owner_data(engine, alembic_config):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    from uuid import NAMESPACE_URL, uuid4, uuid5

    from sqlalchemy import text

    news = uuid5(NAMESPACE_URL, "doelys:category:actualites-doelys")
    data = uuid5(NAMESPACE_URL, "doelys:category:ingenierie-des-donnees")
    current, changed = uuid4(), uuid4()
    try:
        command.downgrade(alembic_config, "0005")
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO editorial_categories (id, name_fr, slug_fr, name_en, slug_en) "
                    "VALUES (:news, 'Actualités DOELYS', 'actualites-doelys', 'Owner name', "
                    "'owner-address'), (:data, 'Ingénierie des données', "
                    "'ingenierie-des-donnees', '', NULL)"
                ),
                {"news": news, "data": data},
            )
            for publication, delay in ((current, "0 seconds"), (changed, "5 minutes")):
                connection.execute(
                    text("INSERT INTO publications (id) VALUES (:id)"), {"id": publication}
                )
                connection.execute(
                    text(
                        "INSERT INTO publication_translations (id, publication_id, locale, "
                        "revision, draft, published, published_slug, updated_at) VALUES "
                        "(:row, :id, 'fr', 4, '{}', jsonb_build_object('updated_at', "
                        "now()::text), :slug, now() + CAST(:delay AS interval))"
                    ),
                    {"row": uuid4(), "id": publication, "slug": str(publication), "delay": delay},
                )
        command.upgrade(alembic_config, "head")
        with engine.connect() as connection:
            categories = dict(
                connection.execute(
                    text("SELECT id, name_en || ' ' || slug_en FROM editorial_categories")
                ).all()
            )
            revisions = dict(
                connection.execute(
                    text("SELECT publication_id, published_revision FROM publication_translations")
                ).all()
            )
            kinds = connection.execute(text("SELECT count(*) FROM editorial_authors")).scalar()
        # An English name already entered by the owner is never replaced.
        assert categories == {
            news: "Owner name owner-address",
            data: "Data Engineering data-engineering",
        }
        assert revisions == {current: 4, changed: 3}
        assert kinds == 0
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_doelys_author_migration_keeps_publications_unchanged(engine, alembic_config):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    import json
    from uuid import uuid4

    from sqlalchemy import text

    doelys, person = uuid4(), uuid4()
    published = {
        "title": "Data et IA",
        "updated_at": "2026-12-07T01:18:10+00:00",
        "author": {"id": str(doelys), "name": "DOELYS", "bio": ""},
    }
    try:
        command.downgrade(alembic_config, "0006")
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO editorial_authors (id, name) "
                    "VALUES (:doelys, 'DOELYS'), (:person, 'Jeanne Martin')"
                ),
                {"doelys": doelys, "person": person},
            )
            for author in (doelys, person):
                publication = uuid4()
                snapshot = {**published, "author": {**published["author"], "id": str(author)}}
                connection.execute(
                    text("INSERT INTO publications (id) VALUES (:id)"), {"id": publication}
                )
                connection.execute(
                    text(
                        "INSERT INTO publication_translations (id, publication_id, locale, "
                        "revision, published_revision, draft, published, published_slug, "
                        "published_at, updated_at) VALUES (:row, :id, 'fr', 5, 5, '{}', "
                        "CAST(:published AS jsonb), :slug, '2026-12-07T01:10:00+00:00', "
                        "'2026-12-07T01:18:10+00:00')"
                    ),
                    {
                        "row": uuid4(),
                        "id": publication,
                        "published": json.dumps(snapshot),
                        "slug": str(author),
                    },
                )
        command.upgrade(alembic_config, "head")
        with engine.connect() as connection:
            authors = {
                row.id: (row.kind, row.revision)
                for row in connection.execute(
                    text("SELECT id, kind, revision FROM editorial_authors")
                )
            }
            versions = {
                row.author: row
                for row in connection.execute(
                    text(
                        "SELECT published->'author'->>'id' AS author, published, revision, "
                        "published_revision, published_at, updated_at "
                        "FROM publication_translations"
                    )
                )
            }
        assert authors == {doelys: ("organization", 2), person: ("person", 1)}
        assert versions[str(doelys)].published == {
            **published,
            "author": {**published["author"], "kind": "organization"},
        }
        assert versions[str(person)].published["author"].get("kind") is None
        # Nothing is republished: revisions and dates stay as the owner left them.
        for version in versions.values():
            assert (version.revision, version.published_revision) == (5, 5)
            assert version.published_at == datetime(2026, 12, 7, 1, 10, tzinfo=UTC)
            assert version.updated_at == datetime(2026, 12, 7, 1, 18, 10, tzinfo=UTC)
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_newsletter_migration_keeps_contact_emails(engine, alembic_config):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    from uuid import uuid4

    from sqlalchemy import text

    inquiry = uuid4()
    try:
        command.downgrade(alembic_config, "0007")
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO inquiries (id, kind, locale, name, email, message, client_hash) "
                    "VALUES (:id, 'contact', 'fr', 'Ada', 'ada@example.com', 'Bonjour DOELYS', 'h')"
                ),
                {"id": inquiry},
            )
            connection.execute(
                text(
                    "INSERT INTO outbox_emails (id, inquiry_id, kind, status, attempts, "
                    "provider_id) VALUES (:a, :id, 'notification', 'sent', 1, 'resend-1'), "
                    "(:b, :id, 'acknowledgement', 'pending', 0, NULL)"
                ),
                {"a": uuid4(), "b": uuid4(), "id": inquiry},
            )
        command.upgrade(alembic_config, "head")
        with engine.begin() as connection:
            rows = connection.execute(
                text(
                    "SELECT kind, status, attempts, provider_id, priority, subscriber_id, "
                    "campaign_id FROM outbox_emails ORDER BY kind"
                )
            ).all()
            # A newsletter email can now share the outbox with contact emails.
            subscriber = connection.execute(
                text(
                    "INSERT INTO newsletter_subscribers (id, email, locale, consent_version, "
                    "client_hash) VALUES (:id, 'reader@example.com', 'en', 'v1', 'h') RETURNING id"
                ),
                {"id": uuid4()},
            ).scalar_one()
            connection.execute(
                text(
                    "INSERT INTO outbox_emails (id, subscriber_id, kind, locale) "
                    "VALUES (:id, :subscriber, 'newsletter_confirmation', 'en')"
                ),
                {"id": uuid4(), "subscriber": subscriber},
            )
        assert [tuple(row) for row in rows] == [
            ("acknowledgement", "pending", 0, None, 0, None, None),
            ("notification", "sent", 1, "resend-1", 0, None, None),
        ]
        command.downgrade(alembic_config, "0007")
        with engine.connect() as connection:
            kept = connection.execute(text("SELECT kind FROM outbox_emails ORDER BY kind")).all()
        # Going back removes newsletter emails only.
        assert [row.kind for row in kept] == ["acknowledgement", "notification"]
        command.upgrade(alembic_config, "head")
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")


def test_test_email_migration_preserves_existing_queue(engine, alembic_config):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    from uuid import uuid4

    from sqlalchemy import text

    campaign, email = uuid4(), uuid4()
    try:
        command.downgrade(alembic_config, "0008")
        with engine.begin() as connection:
            connection.execute(
                text("INSERT INTO newsletter_campaigns (id, name) VALUES (:id, 'Existing draft')"),
                {"id": campaign},
            )
            connection.execute(
                text(
                    "INSERT INTO newsletter_campaign_versions (id, campaign_id, locale, draft) "
                    "VALUES (:id, :campaign, 'fr', "
                    '\'{"subject":"Queued subject","preheader":"","blocks":[]}\'::jsonb)'
                ),
                {"id": uuid4(), "campaign": campaign},
            )
            connection.execute(
                text(
                    "INSERT INTO outbox_emails (id, campaign_id, kind, locale, to_address, "
                    "attempts, provider_id) VALUES (:id, :campaign, 'campaign_test', 'fr', "
                    "'existing@example.com', 2, 'existing-provider')"
                ),
                {"id": email, "campaign": campaign},
            )
        command.upgrade(alembic_config, "head")
        with Session(engine) as session:
            row = session.get(OutboxEmail, email)
            assert row.content_snapshot == {
                "subject": "Queued subject",
                "preheader": "",
                "blocks": [],
            }
            assert (row.status, row.attempts, row.provider_id) == (
                "pending",
                2,
                "existing-provider",
            )
            assert row.to_address == "existing@example.com" and row.campaign_id == campaign
    finally:
        command.upgrade(alembic_config, "head")
