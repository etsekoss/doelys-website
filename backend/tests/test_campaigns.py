import io
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from functools import cache

import pytest
from PIL import Image
from sqlalchemy import event, func, select, update
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in
from test_newsletter import add_subscriber, set_role
from test_worker import FakeSender

from app.config import EditorialSettings
from app.models import (
    NewsletterCampaign,
    NewsletterCampaignVersion,
    NewsletterSubscriber,
    OutboxEmail,
)
from app.services import campaigns, editorial_media
from app.services.emails import RateLimitedError
from app.worker import process_next, schedule_campaigns

ADMIN = "/v1/admin/newsletter"
TEAM = "team@example.com"


@pytest.fixture(autouse=True)
def private_storage(monkeypatch, tmp_path):
    monkeypatch.setattr(
        editorial_media,
        "settings",
        cache(lambda: EditorialSettings(_env_file=None, editorial_media_dir=tmp_path)),
    )
    return tmp_path


@pytest.fixture
def admin(client, account):
    return credentials(sign_in(client, account))


@pytest.fixture
def image(client, admin):
    output = io.BytesIO()
    Image.new("RGB", (40, 30), (46, 144, 222)).save(output, "PNG")
    response = client.post(
        "/v1/admin/editorial/media",
        headers=admin,
        files={"file": ("visual.png", output.getvalue(), "image/png")},
        data={"label": "Visual"},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def content(subject="Nouveautés DOELYS", text="Bonjour <script>alert(1)</script>", image=None):
    blocks = [{"type": "paragraph", "content": [{"text": text}]}]
    if image:
        blocks.append({"type": "image", "media_id": image, "alt": "Schéma", "caption": ""})
    return {"subject": subject, "preheader": "Les nouvelles du mois", "blocks": blocks}


def save(client, headers, campaign, fr=None, en=None, name="Décembre"):
    return client.put(
        f"{ADMIN}/campaigns/{campaign['id']}",
        headers=headers,
        json={
            "expected_revision": campaign["revision"],
            "name": name,
            "fr": {"enabled": True, "content": fr or content()},
            "en": en
            or {"enabled": False, "content": {"subject": "", "preheader": "", "blocks": []}},
        },
    )


@pytest.fixture
def campaign(client, admin):
    created = client.post(f"{ADMIN}/campaigns", headers=admin)
    assert created.status_code == 201, created.text
    saved = save(client, admin, created.json())
    assert saved.status_code == 200, saved.text
    return saved.json()


def schedule(client, headers, campaign, **values):
    return client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/schedule",
        headers=headers,
        json={"expected_revision": campaign["revision"], "confirmed": True, **values},
    )


def drain(engine, sender):
    processed = []
    while (result := process_next(engine, sender, TEAM)) is not None:
        processed.append(result)
    return processed


def test_campaign_list_loads_translations_in_one_query(client, admin, engine, campaign):
    with Session(engine) as session, session.begin():
        session.add_all(
            NewsletterCampaign(
                versions=[
                    NewsletterCampaignVersion(
                        locale="fr", enabled=True, draft=campaigns.empty_content()
                    ),
                    NewsletterCampaignVersion(
                        locale="en", enabled=False, draft=campaigns.empty_content()
                    ),
                ]
            )
            for _ in range(4)
        )
    queries = []

    def capture(_connection, _cursor, statement, _parameters, _context, _many):
        if "FROM newsletter_campaign_versions" in statement:
            queries.append(statement)

    event.listen(engine, "before_cursor_execute", capture)
    try:
        response = client.get(f"{ADMIN}/campaigns", headers=admin)
    finally:
        event.remove(engine, "before_cursor_execute", capture)
    assert response.status_code == 200
    assert len(response.json()["items"]) == 5
    assert all(item["languages"] == ["fr"] for item in response.json()["items"])
    assert len(queries) == 1


def campaign_rows(engine):
    with Session(engine) as session:
        return session.scalars(
            select(OutboxEmail).where(OutboxEmail.kind == "campaign").order_by(OutboxEmail.id)
        ).all()


def test_campaign_drafts_are_versioned(client, admin):
    created = client.post(f"{ADMIN}/campaigns", headers=admin).json()
    assert created["status"] == "draft"
    assert created["revision"] == 1
    assert [(v["locale"], v["enabled"]) for v in created["versions"]] == [
        ("en", False),
        ("fr", True),
    ]

    saved = save(client, admin, created).json()
    assert saved["revision"] == 2
    assert saved["name"] == "Décembre"
    assert save(client, admin, saved).json()["revision"] == 2  # identical: nothing to save
    stale = save(client, admin, created, fr=content(subject="Autre"))
    assert stale.status_code == 409
    listed = client.get(f"{ADMIN}/campaigns", headers=admin).json()
    assert listed["total"] == 1
    assert listed["items"][0]["subjects"] == {"en": "", "fr": "Nouveautés DOELYS"}
    assert listed["items"][0]["languages"] == ["fr"]


@pytest.mark.parametrize(
    "fr",
    [
        content(subject="Ligne\nInjectée"),
        {**content(), "blocks": [{"type": "link", "text": "Clic", "url": "javascript:alert(1)"}]},
        {**content(), "blocks": [{"type": "html", "html": "<b>libre</b>"}]},
    ],
)
def test_unsafe_content_is_refused(client, admin, campaign, fr):
    assert save(client, admin, campaign, fr=fr).status_code == 422


@pytest.mark.parametrize("language", ["fr", "en"])
@pytest.mark.parametrize("field", ["subject", "preheader"])
@pytest.mark.parametrize("control", ["\t", "\r\n", "\x00", "\x0b", "\x7f"])
def test_monoline_controls_remain_rejected_by_the_api(
    client, admin, campaign, language, field, control
):
    versions = {
        "fr": {"enabled": True, "content": content()},
        "en": {"enabled": True, "content": content(subject="Data news")},
    }
    versions[language]["content"][field] = f"Before{control}after"
    response = client.put(
        f"{ADMIN}/campaigns/{campaign['id']}",
        headers=admin,
        json={"expected_revision": campaign["revision"], "name": "Monoline test", **versions},
    )
    assert response.status_code == 422
    assert {
        "field": f"{language}.content.{field}",
        "code": "string_pattern_mismatch",
    } in response.json()["fields"]


@pytest.mark.parametrize("language", ["fr", "en"])
@pytest.mark.parametrize(
    "preview", ["", "  Évolution  des données — été\u00a0: العربية 中文 👩‍💻  "]
)
def test_unicode_and_empty_preview_survive_save_and_simulated_editorial_send(
    client, admin, campaign, engine, language, preview
):
    subject = "  Évolution  des données — été 👩‍💻  "
    versions = {
        "fr": {"enabled": language == "fr", "content": content(subject=subject)},
        "en": {"enabled": language == "en", "content": content(subject=subject)},
    }
    versions[language]["content"]["preheader"] = preview
    saved = client.put(
        f"{ADMIN}/campaigns/{campaign['id']}",
        headers=admin,
        json={"expected_revision": campaign["revision"], "name": "Unicode test", **versions},
    )
    assert saved.status_code == 200
    version = next(item for item in saved.json()["versions"] if item["locale"] == language)
    assert version["content"]["subject"] == subject
    assert version["content"]["preheader"] == preview
    queued = client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/test",
        headers=admin,
        json={"locale": language, "address": "simulated@example.com"},
    )
    assert queued.status_code == 202
    sender = FakeSender()
    drain(engine, sender)
    [(email, _)] = sender.sent
    assert email.subject == f"[TEST] {subject}"
    assert email.to == "simulated@example.com" and email.html and email.text


def test_preview_escapes_text_and_marks_the_unsubscribe_link(client, admin, campaign, image):
    campaign = save(client, admin, campaign, fr=content(image=image)).json()
    url = f"{ADMIN}/campaigns/{campaign['id']}/preview/fr"
    preview = client.get(url, headers=admin).json()
    assert preview["subject"] == "Nouveautés DOELYS"
    assert "&lt;script&gt;" in preview["html"]
    assert "<script" not in preview["html"]
    assert f"http://localhost:3000/fr/newsletter/media/{image}" in preview["html"]
    assert 'href="http://localhost:3000/fr/newsletter/desabonnement"' in preview["html"]
    assert "Bonjour <script>alert(1)</script>" in preview["text"]

    private = client.get(url, params={"media": "/fr/admin/newsletter/media"}, headers=admin).json()
    assert f'src="/fr/admin/newsletter/media/{image}"' in private["html"]
    for prefix in ("https://evil.example", "//evil.example", '/a"onerror=x'):
        assert client.get(url, params={"media": prefix}, headers=admin).status_code == 422


def test_scheduling_checks_every_enabled_version(client, admin, campaign, image):
    incomplete = save(
        client,
        admin,
        campaign,
        fr={**content(subject=" "), "blocks": [{"type": "image", "media_id": image, "alt": ""}]},
        en={"enabled": True, "content": {"subject": "News", "preheader": "", "blocks": []}},
    ).json()
    response = schedule(client, admin, incomplete)
    assert response.status_code == 422
    assert {(f["field"], f["code"]) for f in response.json()["fields"]} == {
        ("fr.subject", "required"),
        ("fr.blocks.0.alt", "required"),
        ("en.blocks", "required"),
    }


def test_scheduling_needs_a_confirmation_and_a_coming_date(client, admin, campaign):
    past = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    response = schedule(client, admin, campaign, at=past)
    assert response.status_code == 422
    assert response.json()["fields"] == [{"field": "scheduled_at", "code": "past"}]
    distant = (datetime.now(UTC) + timedelta(days=400)).isoformat()
    response = schedule(client, admin, campaign, at=distant)
    assert response.json()["fields"] == [{"field": "scheduled_at", "code": "too_late"}]
    unconfirmed = client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/schedule",
        headers=admin,
        json={"expected_revision": campaign["revision"]},
    )
    assert unconfirmed.status_code == 422
    stale = schedule(client, admin, {**campaign, "revision": campaign["revision"] - 1})
    assert stale.status_code == 409


def test_scheduling_freezes_the_campaign_until_unscheduled(client, admin, campaign, image):
    campaign = save(client, admin, campaign, fr=content(image=image)).json()
    later = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    scheduled = schedule(client, admin, campaign, at=later)
    assert scheduled.status_code == 200, scheduled.text
    scheduled = scheduled.json()
    assert scheduled["status"] == "scheduled"
    assert {v["locale"]: v["frozen"] for v in scheduled["versions"]} == {"en": False, "fr": True}

    assert save(client, admin, scheduled).status_code == 409
    response = client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/unschedule",
        headers=admin,
        json={"expected_revision": scheduled["revision"]},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "draft"
    assert response.json()["scheduled_at"] is None
    assert not any(v["frozen"] for v in response.json()["versions"])


def test_images_become_public_once_scheduled_and_stay_in_use(client, admin, campaign, image):
    campaign = save(client, admin, campaign, fr=content(image=image)).json()
    public = f"/v1/newsletter/media/fr/{image}"
    assert client.get(public).status_code == 404
    assert client.get(f"{ADMIN}/media/{image}", headers=admin).status_code == 200
    removal = client.delete(f"/v1/admin/editorial/media/{image}", headers=admin)
    assert removal.status_code == 409

    schedule(client, admin, campaign, at=(datetime.now(UTC) + timedelta(days=1)).isoformat())
    assert client.get(public).status_code == 200
    assert client.get(f"/v1/newsletter/media/en/{image}").status_code == 404


def test_each_subscriber_receives_their_language_once(client, admin, campaign, engine):
    french = [add_subscriber(engine, f"fr{index}@example.com") for index in range(2)]
    add_subscriber(engine, "en@example.com", locale="en")
    add_subscriber(engine, "gone@example.com", "unsubscribed")
    add_subscriber(engine, "waiting@example.com", "pending")
    assert schedule(client, admin, campaign).status_code == 200

    schedule_campaigns(engine)
    rows = campaign_rows(engine)
    assert sorted(row.subscriber_id for row in rows) == sorted(french)
    assert all(len(row.secret) == 43 and row.priority == 1 for row in rows)
    sender = FakeSender()
    drain(engine, sender)

    assert sorted(email.to for email, _ in sender.sent) == ["fr0@example.com", "fr1@example.com"]
    for email, _ in sender.sent:
        assert email.subject == "Nouveautés DOELYS"
        [token] = re.findall(r"desabonnement\?token=([A-Za-z0-9_-]{43})", email.html)
        assert email.headers == {
            "List-Unsubscribe": f"<http://localhost:3000/fr/newsletter/one-click?token={token}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
        assert token in email.text
    assert all(row.secret is None and row.status == "sent" for row in campaign_rows(engine))

    schedule_campaigns(engine)
    info = client.get(f"{ADMIN}/campaigns/{campaign['id']}", headers=admin).json()
    assert info["status"] == "sent"
    assert info["stats"]["sent"] == 2
    with Session(engine) as session:
        assert session.get(NewsletterCampaign, campaign["id"]).completed_at is not None


def test_unsubscribing_during_a_campaign_skips_the_waiting_email(client, admin, campaign, engine):
    for index in range(2):
        add_subscriber(engine, f"fr{index}@example.com")
    schedule(client, admin, campaign)
    schedule_campaigns(engine)
    first = campaign_rows(engine)[0]
    response = client.post("/v1/newsletter/unsubscribe", json={"token": first.secret})
    assert response.json() == {"status": "unsubscribed"}

    sender = FakeSender()
    drain(engine, sender)
    assert len(sender.sent) == 1
    statuses = sorted(row.status for row in campaign_rows(engine))
    assert statuses == ["sent", "skipped"]


def test_a_subscriber_who_changed_language_is_skipped(client, admin, campaign, engine):
    subscriber = add_subscriber(engine)
    schedule(client, admin, campaign)
    schedule_campaigns(engine)
    with Session(engine) as session, session.begin():
        session.get(NewsletterSubscriber, subscriber).locale = "en"
    sender = FakeSender()
    drain(engine, sender)
    assert sender.sent == []
    assert [row.status for row in campaign_rows(engine)] == ["skipped"]


def test_paused_campaigns_wait_and_cancelled_ones_stop(client, admin, campaign, engine):
    for index in range(3):
        add_subscriber(engine, f"fr{index}@example.com")
    scheduled = schedule(client, admin, campaign).json()
    schedule_campaigns(engine)
    url = f"{ADMIN}/campaigns/{campaign['id']}"

    paused = client.post(
        f"{url}/pause", headers=admin, json={"expected_revision": scheduled["revision"]}
    )
    assert paused.json()["status"] == "paused"
    sender = FakeSender()
    assert drain(engine, sender) == []
    resumed = client.post(
        f"{url}/resume", headers=admin, json={"expected_revision": paused.json()["revision"]}
    )
    assert resumed.json()["status"] == "sending"
    assert process_next(engine, sender, TEAM) is not None
    assert len(sender.sent) == 1

    cancelled = client.post(
        f"{url}/cancel", headers=admin, json={"expected_revision": resumed.json()["revision"]}
    )
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["stats"] == {
        "pending": 0,
        "sent": 1,
        "failed": 0,
        "skipped": 0,
        "cancelled": 2,
        "delivered": 0,
        "bounced": 0,
        "complained": 0,
    }
    assert all(row.secret is None for row in campaign_rows(engine) if row.status == "cancelled")
    assert drain(engine, sender) == []
    wrong = client.post(
        f"{url}/resume", headers=admin, json={"expected_revision": cancelled.json()["revision"]}
    )
    assert wrong.status_code == 409


def test_contact_emails_go_before_campaign_emails(client, admin, campaign, engine, payload):
    for index in range(3):
        add_subscriber(engine, f"fr{index}@example.com")
    schedule(client, admin, campaign)
    schedule_campaigns(engine)
    assert client.post("/v1/inquiries", json=payload).status_code == 201

    sender = FakeSender()
    drain(engine, sender)
    kinds = [email.to for email, _ in sender.sent]
    assert set(kinds[:2]) == {TEAM, payload["email"]}


def test_two_launches_create_one_email_per_subscriber(client, admin, campaign, engine):
    for index in range(20):
        add_subscriber(engine, f"fr{index}@example.com")
    schedule(client, admin, campaign)

    def launch():
        with Session(engine) as session:
            return campaigns.launch_due(session)

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: launch(), range(2)))
    assert sorted(results) == [False, True]
    assert len(campaign_rows(engine)) == 20


def test_rate_limits_delay_without_counting_a_failure(client, admin, campaign, engine):
    add_subscriber(engine)
    schedule(client, admin, campaign)
    schedule_campaigns(engine)

    result = process_next(engine, FakeSender(RateLimitedError("Resend 429", 30)), TEAM)
    assert result.pause == 30
    [row] = campaign_rows(engine)
    assert (row.status, row.attempts, row.last_error) == ("pending", 0, "RateLimitedError")
    with Session(engine) as session:
        delay = session.scalar(select(OutboxEmail.next_attempt_at - func.now()))
    assert timedelta(seconds=25) < delay <= timedelta(seconds=30)


def test_campaign_emails_are_paced(client, admin, campaign, engine):
    add_subscriber(engine)
    schedule(client, admin, campaign)
    schedule_campaigns(engine)
    assert process_next(engine, FakeSender(), TEAM, campaign_pause=0.6).pause == 0.6


def test_test_sends_are_marked_and_limited(client, admin, campaign, engine):
    url = f"{ADMIN}/campaigns/{campaign['id']}/test"
    response = client.post(url, headers=admin, json={"locale": "fr", "address": "Me@Example.com"})
    assert response.status_code == 202
    assert (
        client.post(
            url, headers=admin, json={"locale": "en", "address": "me@example.com"}
        ).status_code
        == 422
    )

    sender = FakeSender()
    drain(engine, sender)
    [(email, _)] = sender.sent
    assert email.to == "me@example.com"
    assert email.subject == "[TEST] Nouveautés DOELYS"
    assert "Envoi de test" in email.html
    assert email.headers == {}
    for _ in range(9):
        client.post(url, headers=admin, json={"locale": "fr", "address": "me@example.com"})
    response = client.post(url, headers=admin, json={"locale": "fr", "address": "me@example.com"})
    assert response.status_code == 429
    assert response.json()["code"] == "too_many_tests"


def test_only_administrators_delete_draft_campaigns(client, admin, engine, campaign):
    set_role(engine, "marketing")
    marketing = admin
    url = f"{ADMIN}/campaigns/{campaign['id']}"
    assert client.delete(url, headers=marketing).status_code == 403
    scheduled = schedule(client, marketing, campaign)
    assert scheduled.status_code == 200

    set_role(engine, "admin")  # Permissions follow the role at once.
    assert client.delete(url, headers=admin).status_code == 409
    client.post(
        f"{url}/unschedule", headers=admin, json={"expected_revision": scheduled.json()["revision"]}
    )
    assert client.delete(url, headers=admin).status_code == 204
    assert client.get(url, headers=admin).status_code == 404
    with Session(engine) as session:
        assert session.scalars(select(NewsletterCampaignVersion)).all() == []


def test_audience_counts_active_subscribers_by_language(client, admin, engine):
    add_subscriber(engine, "a@example.com")
    add_subscriber(engine, "b@example.com", locale="en")
    add_subscriber(engine, "c@example.com", "pending")
    assert client.get(f"{ADMIN}/audience", headers=admin).json() == {"fr": 1, "en": 1}


def test_scheduled_campaigns_start_only_when_due(client, admin, campaign, engine):
    add_subscriber(engine)
    later = (datetime.now(UTC) + timedelta(hours=1)).isoformat()
    schedule(client, admin, campaign, at=later)
    schedule_campaigns(engine)
    assert campaign_rows(engine) == []
    with Session(engine) as session, session.begin():
        session.execute(
            update(NewsletterCampaign).values(scheduled_at=func.now() - timedelta(seconds=1))
        )
    schedule_campaigns(engine)
    assert len(campaign_rows(engine)) == 1


def test_test_email_and_retries_keep_the_queued_content(client, admin, campaign, engine):
    response = client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/test",
        headers=admin,
        json={"locale": "fr", "address": "me@example.com"},
    )
    assert response.status_code == 202
    campaign = save(client, admin, campaign, fr=content(subject="Changed after queuing")).json()
    failing = FakeSender(TimeoutError("Provider timed out"))
    drain(engine, failing)
    assert failing.sent[0][0].subject == "[TEST] Nouveautés DOELYS"
    save(client, admin, campaign, fr=content(subject="Changed again before retrying"))
    with Session(engine) as session, session.begin():
        session.execute(update(OutboxEmail).values(next_attempt_at=func.now()))
    working = FakeSender()
    drain(engine, working)
    assert working.sent == failing.sent


def test_testing_one_image_never_exposes_later_draft_images(client, admin, campaign, image):
    campaign = save(client, admin, campaign, fr=content(image=image)).json()
    client.post(
        f"{ADMIN}/campaigns/{campaign['id']}/test",
        headers=admin,
        json={"locale": "fr", "address": "me@example.com"},
    ).raise_for_status()
    output = io.BytesIO()
    Image.new("RGB", (40, 30)).save(output, "PNG")
    later = client.post(
        "/v1/admin/editorial/media",
        headers=admin,
        files={"file": ("later.png", output.getvalue(), "image/png")},
        data={"label": "Private later image"},
    ).json()["id"]
    campaign = save(client, admin, campaign, fr=content(image=later)).json()
    assert client.get(f"/v1/newsletter/media/fr/{image}").status_code == 200
    assert client.get(f"/v1/newsletter/media/fr/{later}").status_code == 404
    assert client.get(f"/v1/newsletter/media/en/{image}").status_code == 404
    assert client.delete(f"/v1/admin/editorial/media/{image}", headers=admin).status_code == 409
    # A test email keeps its image even after the composer removes it from the draft.
    save(client, admin, campaign, fr=content())
    assert client.delete(f"/v1/admin/editorial/media/{image}", headers=admin).status_code == 409
    assert client.delete(f"/v1/admin/editorial/media/{later}", headers=admin).status_code == 204


@pytest.mark.parametrize("role", ["editor", "recruiter"])
def test_campaign_permission_is_checked_before_record_lookup(client, admin, engine, campaign, role):
    set_role(engine, role)
    for path in ("/campaigns", f"/campaigns/{campaign['id']}", "/audience", "/media"):
        assert client.get(f"{ADMIN}{path}", headers=admin).status_code == 403
    assert client.post(f"{ADMIN}/campaigns", headers=admin).status_code == 403
