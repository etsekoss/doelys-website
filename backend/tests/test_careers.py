from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from alembic import command
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in

from app.models import (
    AdminUser,
    CareerSettings,
    JobOffer,
    JobTranslation,
    NewsletterCampaign,
    OutboxEmail,
)

ADMIN = "/v1/admin/careers"
PUBLIC = "/v1/careers"


@pytest.fixture
def admin(client, account):
    return credentials(sign_in(client, account))


def draft(**changes):
    return {
        "title": "Offre de test",
        "slug": "offre-test",
        "location": "Lieu de test",
        "contract": "Stage",
        "domain": "Domaine de test",
        **{
            field: [
                {"type": "paragraph", "content": [{"text": f"Texte {field} <script>test</script>"}]}
            ]
            for field in ("description", "missions", "skills")
        },
        **changes,
    }


@pytest.fixture
def offer(client, admin):
    created = client.post(f"{ADMIN}/offers", headers=admin, json={"locale": "fr"})
    assert created.status_code == 201, created.text
    return save(client, admin, created.json(), "fr", draft()).json()


def save(client, admin, offer, locale, value):
    return client.put(
        f"{ADMIN}/offers/{offer['id']}/{locale}",
        headers=admin,
        json={"expected_revision": offer["revision"], "draft": value},
    )


def publish(client, admin, offer, locale="fr"):
    return client.post(
        f"{ADMIN}/offers/{offer['id']}/{locale}/publish",
        headers=admin,
        json={"expected_revision": offer["revision"], "approved": True},
    )


def act(client, admin, offer, action):
    path = f"{ADMIN}/offers/{offer['id']}" + ("" if action == "delete" else f"/{action}")
    return client.request(
        "DELETE" if action == "delete" else "POST",
        path,
        headers=admin,
        json={"expected_revision": offer["revision"], "confirmed": True},
    )


def test_draft_preview_and_published_snapshot_are_separate(client, admin, offer):
    path = f"{PUBLIC}/fr/offers/offre-test"
    assert client.get(path).status_code == 404
    assert client.get(f"{PUBLIC}/fr/offers").json()["items"] == []
    preview = client.get(f"{ADMIN}/offers/{offer['id']}/fr/preview", headers=admin)
    assert preview.status_code == 200 and preview.headers["cache-control"] == "no-store"
    assert preview.json()["title"] == "Offre de test"
    published = publish(client, admin, offer).json()
    snapshot = client.get(path).json()
    assert snapshot["translations"] == {"fr": "offre-test"}
    assert "revision" not in snapshot and "draft" not in snapshot
    changed = save(client, admin, published, "fr", draft(title="Modification privée")).json()
    assert changed["versions"][0]["status"] == "changed"
    assert client.get(path).json() == snapshot
    assert client.get(f"{PUBLIC}/sitemap").json()[0]["slug"] == "offre-test"


def test_languages_need_independent_publication_and_approval(client, admin, offer):
    offer = publish(client, admin, offer).json()
    offer = save(
        client,
        admin,
        offer,
        "en",
        draft(title="Test opening", slug="test-opening", contract="Internship"),
    ).json()
    path = f"{ADMIN}/offers/{offer['id']}/en/publish"
    assert (
        client.post(
            path, headers=admin, json={"expected_revision": offer["revision"], "approved": False}
        ).status_code
        == 422
    )
    assert client.get(f"{PUBLIC}/en/offers/test-opening").status_code == 404
    offer = publish(client, admin, offer, "en").json()
    assert client.get(f"{PUBLIC}/fr/offers/offre-test").json()["translations"] == {
        "fr": "offre-test",
        "en": "test-opening",
    }
    assert len(client.get(f"{PUBLIC}/sitemap").json()) == 2


@pytest.mark.parametrize(
    "field",
    ["title", "slug", "location", "contract", "domain", "description", "missions", "skills"],
)
def test_incomplete_offer_cannot_be_published(client, admin, offer, field):
    value = [] if field in ("description", "missions", "skills") else " " if field != "slug" else ""
    offer = save(client, admin, offer, "fr", draft(**{field: value})).json()
    response = publish(client, admin, offer)
    assert response.status_code == 422
    assert {error["field"] for error in response.json()["fields"]} == {field}


@pytest.mark.parametrize(
    "blocks",
    [
        [{"type": "image", "media_id": str(uuid4()), "alt": "No uploads"}],
        [{"type": "paragraph", "content": [{"text": "link", "href": "javascript:alert(1)"}]}],
        [{"type": "paragraph", "content": [{"text": "link", "href": "//evil.example"}]}],
        [{"type": "html", "html": "<script>alert(1)</script>"}],
    ],
)
def test_file_blocks_and_unsafe_markup_are_refused(client, admin, offer, blocks):
    assert save(client, admin, offer, "fr", draft(description=blocks)).status_code == 422


def test_close_archive_restore_and_administrator_deletion(client, admin, offer, engine):
    offer = publish(client, admin, offer).json()
    offer = save(client, admin, offer, "en", draft(slug="test-opening")).json()
    offer = publish(client, admin, offer, "en").json()
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = "recruiter"
    assert act(client, admin, offer, "delete").status_code == 403
    offer = act(client, admin, offer, "close").json()
    assert all(v["status"] == "closed" for v in offer["versions"])
    for locale, slug in (("fr", "offre-test"), ("en", "test-opening")):
        assert client.get(f"{PUBLIC}/{locale}/offers/{slug}").status_code == 404
    assert client.get(f"{PUBLIC}/sitemap").json() == []
    offer = publish(client, admin, offer).json()
    assert client.get(f"{PUBLIC}/en/offers/test-opening").status_code == 404
    offer = act(client, admin, offer, "archive").json()
    assert save(client, admin, offer, "fr", draft()).status_code == 409
    assert publish(client, admin, offer).status_code == 409
    assert act(client, admin, offer, "delete").status_code == 403
    restored = act(client, admin, offer, "restore").json()
    assert all(v["status"] == "draft" for v in restored["versions"])
    archived = act(client, admin, restored, "archive").json()
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = "admin"
    assert act(client, admin, archived, "delete").status_code == 204
    assert client.get(f"{ADMIN}/offers/{offer['id']}", headers=admin).status_code == 404
    with Session(engine) as session:
        assert session.scalars(select(JobTranslation)).all() == []
        assert session.scalars(select(OutboxEmail)).all() == []


def test_revision_conflicts_no_op_save_and_slug_collision(client, admin, offer):
    assert save(client, admin, offer, "fr", draft()).json()["revision"] == offer["revision"]
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(
            pool.map(
                lambda title: save(client, admin, offer, "fr", draft(title=title)),
                ["First", "Second"],
            )
        )
    assert sorted(result.status_code for result in results) == [200, 409]
    current = next(result.json() for result in results if result.status_code == 200)
    publish(client, admin, current).raise_for_status()
    other = client.post(f"{ADMIN}/offers", headers=admin, json={"locale": "fr"}).json()
    other = save(client, admin, other, "fr", draft()).json()
    assert publish(client, admin, other).status_code == 409


def test_search_filters_and_pagination(client, admin, offer):
    assert (
        client.get(
            f"{ADMIN}/offers?q=OFFRE&locale=fr&domain=Domaine&contract=Stage&status=draft",
            headers=admin,
        ).json()["total"]
        == 1
    )
    assert client.get(f"{ADMIN}/offers?q=%25", headers=admin).json()["total"] == 0
    assert client.get(f"{ADMIN}/offers?status=archived", headers=admin).json()["total"] == 0
    assert client.get(f"{ADMIN}/offers?locale=en", headers=admin).json()["total"] == 0
    assert client.get(f"{ADMIN}/offers?page=0", headers=admin).status_code == 422
    assert client.get(f"{ADMIN}/offers?status=unknown", headers=admin).status_code == 422
    assert client.get(f"{PUBLIC}/fr/offers?page=2").json()["items"] == []


@pytest.mark.parametrize("role", ["editor", "marketing"])
def test_roles_cannot_access_recruitment_data(client, admin, offer, engine, role):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    for path in (
        "/offers",
        f"/offers/{offer['id']}",
        "/settings",
        f"/offers/{offer['id']}/fr/preview",
    ):
        assert client.get(f"{ADMIN}{path}", headers=admin).status_code == 403
    assert client.post(f"{ADMIN}/offers", headers=admin, json={"locale": "fr"}).status_code == 403


def test_security_and_spontaneous_application_gate(client, admin, offer, engine):
    assert client.get(f"{ADMIN}/offers").status_code == 401
    assert (
        client.get(f"{PUBLIC}/fr/offers", headers={"Authorization": "Bearer invalid"}).status_code
        == 401
    )
    assert (
        client.post(
            f"{ADMIN}/offers",
            headers={"X-Admin-Session": admin["X-Admin-Session"]},
            json={"locale": "fr"},
        ).status_code
        == 403
    )
    config = client.get(f"{ADMIN}/settings", headers=admin).json()
    response = client.put(
        f"{ADMIN}/settings",
        headers=admin,
        json={"expected_revision": config["revision"], "spontaneous_enabled": True},
    )
    assert response.status_code == 409 and response.json()["code"] == "applications_unavailable"
    with Session(engine) as session, session.begin():
        session.get(CareerSettings, 1).spontaneous_enabled = True
    assert client.get(f"{PUBLIC}/settings").json()["spontaneous_enabled"] is False
    assert client.get(f"{PUBLIC}/settings").json()["applications_available"] is False
    assert (
        client.post(
            f"{ADMIN}/offers/{offer['id']}/archive",
            headers=admin,
            json={"expected_revision": offer["revision"], "confirmed": False},
        ).status_code
        == 422
    )


def test_job_migration_preserves_existing_accounts_and_newsletter(engine, alembic_config, account):
    if not engine.url.database.endswith("_test"):
        raise RuntimeError("Migration test requires a dedicated test database")
    with Session(engine) as session, session.begin():
        user = session.scalar(select(AdminUser))
        before = (user.id, user.password_hash, user.totp_ciphertext)
        campaign = NewsletterCampaign(name="Existing draft")
        session.add(campaign)
        session.flush()
        campaign_id = campaign.id
    try:
        command.downgrade(alembic_config, "0009")
        command.upgrade(alembic_config, "head")
        with Session(engine) as session:
            user = session.scalar(select(AdminUser))
            assert (user.id, user.password_hash, user.totp_ciphertext) == before
            assert session.get(NewsletterCampaign, campaign_id).name == "Existing draft"
            assert session.scalars(select(JobOffer)).all() == []
            assert session.get(CareerSettings, 1).spontaneous_enabled is False
        command.check(alembic_config)
    finally:
        command.upgrade(alembic_config, "head")
