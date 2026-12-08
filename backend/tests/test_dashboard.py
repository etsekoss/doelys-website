from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in

from app.models import (
    AdminUser,
    Inquiry,
    JobApplication,
    JobOffer,
    JobTranslation,
    NewsletterCampaign,
    NewsletterSubscriber,
    Publication,
    PublicationTranslation,
)
from app.services import dashboard

BASE = "/v1/admin/dashboard"
# 11:00 in Paris: the 7-day period runs from December 2 to 8, the previous one from November 25.
NOW = datetime(2026, 12, 8, 10, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def frozen_now(monkeypatch):
    monkeypatch.setattr(dashboard, "now", lambda: NOW)


def days_ago(days: int, hour: int = 9) -> datetime:
    return NOW.replace(hour=hour) - timedelta(days=days)


@pytest.fixture
def records(engine):
    with Session(engine) as session, session.begin():
        for index, (created, status) in enumerate(
            [
                (days_ago(0), "new"),
                # 23:30 UTC on December 7 is already December 8 in Paris.
                (datetime(2026, 12, 7, 23, 30, tzinfo=UTC), "new"),
                (days_ago(1), "in_progress"),
                (days_ago(8), "closed"),
                (days_ago(20), "closed"),
            ]
        ):
            session.add(
                Inquiry(
                    kind="contact",
                    status=status,
                    locale="fr",
                    name=f"Private person {index}",
                    email=f"person{index}@example.com",
                    message="Private message",
                    client_hash="private-network-fingerprint",
                    created_at=created,
                )
            )
        live, draft, archived = Publication(), Publication(), Publication(archived_at=NOW)
        session.add_all([live, draft, archived])
        session.flush()
        session.add_all(
            [
                PublicationTranslation(
                    publication_id=live.id,
                    locale="fr",
                    draft={"title": "Live"},
                    published={"title": "Live publication"},
                    published_at=days_ago(2),
                    published_revision=1,
                ),
                # A later translation does not make the publication new again.
                PublicationTranslation(
                    publication_id=live.id,
                    locale="en",
                    draft={"title": "Live"},
                    published={"title": "Live publication EN"},
                    published_at=days_ago(1),
                    published_revision=1,
                ),
                PublicationTranslation(
                    publication_id=draft.id, locale="fr", draft={"title": "Draft"}
                ),
                PublicationTranslation(
                    publication_id=archived.id,
                    locale="fr",
                    draft={"title": "Archived"},
                    published={"title": "Archived publication"},
                    published_at=days_ago(3),
                    published_revision=1,
                ),
            ]
        )
        for email, status, confirmed in [
            ("active@example.com", "active", days_ago(3)),
            ("left@example.com", "unsubscribed", days_ago(10)),
            ("waiting@example.com", "pending", None),
        ]:
            session.add(
                NewsletterSubscriber(
                    email=email,
                    locale="fr",
                    status=status,
                    consent_version="2026-12-07",
                    confirmed_at=confirmed,
                    client_hash="0" * 64,
                )
            )
        session.add(NewsletterCampaign(name="December letter", status="sent", completed_at=NOW))
        session.add(NewsletterCampaign(name="Draft letter"))
        open_offer, closed_offer = JobOffer(), JobOffer(closed_at=NOW)
        session.add_all([open_offer, closed_offer])
        session.flush()
        for offer in (open_offer, closed_offer):
            session.add(
                JobTranslation(
                    offer_id=offer.id,
                    locale="fr",
                    draft={"title": "Data engineer"},
                    published={"title": "Data engineer"},
                    published_at=days_ago(4),
                )
            )
        for created, status in [(days_ago(0), "received"), (days_ago(9), "reviewing")]:
            session.add(
                JobApplication(
                    submission_id=uuid4(),
                    request_digest="0" * 64,
                    kind="offer",
                    offer_id=open_offer.id,
                    offer_title="Data engineer",
                    locale="fr",
                    first_name="Private",
                    last_name="Candidate",
                    email="candidate@example.com",
                    phone="",
                    cover_letter="",
                    linkedin="",
                    portfolio="",
                    desired_role="",
                    privacy_version="2026-12-07",
                    status=status,
                    cv_key=uuid4(),
                    cv_size=1,
                    cv_sha256="0" * 64,
                    created_at=created,
                )
            )


def headers_for(client, account, engine, role="admin"):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    return credentials(sign_in(client, account))


def test_requires_a_session_and_a_known_period(client, account, engine):
    assert client.get(BASE).status_code == 401
    headers = headers_for(client, account, engine)
    for days in ("14", "0", "abc"):
        assert client.get(BASE, params={"days": days}, headers=headers).status_code == 422
    response = client.get(BASE, headers=headers)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"


def test_figures_come_from_recorded_dates(client, account, engine, records):
    data = client.get(BASE, headers=headers_for(client, account, engine)).json()
    assert data["days"] == 7
    assert data["dates"] == [str(date(2026, 12, 2) + timedelta(days=day)) for day in range(7)]
    series = {item["key"]: item["values"] for item in data["series"]}
    assert list(series) == ["inquiries", "publications", "subscribers", "applications"]
    assert series["inquiries"] == [0, 0, 0, 0, 0, 1, 2]
    assert series["publications"] == [0, 0, 0, 0, 1, 0, 0]
    assert series["subscribers"] == [0, 0, 0, 1, 0, 0, 0]
    assert series["applications"] == [0, 0, 0, 0, 0, 0, 1]
    assert data["metrics"] == {
        "inquiries": {"current": 3, "previous": 1},
        "publications": {"total": 1, "added": 1},
        "subscribers": {"total": 1, "added": 1},
        "offers": {"total": 1, "added": None},
        "applications": {"current": 1, "previous": 1},
    }
    assert data["pending"] == {"inquiries": 2, "applications": 1, "drafts": 1}
    events = data["activity"]
    # The five latest events of all modules, newest first.
    assert len(events) == 5
    assert [event["at"] for event in events] == sorted(
        (event["at"] for event in events), reverse=True
    )
    assert events[0]["kind"] == "campaign"
    assert {event["kind"] for event in events[1:3]} == {"inquiry", "application"}
    assert events[3]["kind"] == "inquiry" and events[3]["at"].startswith("2026-12-07T23:30")
    assert "Archived publication" not in str(events)
    assert "private-network-fingerprint" not in str(data)
    assert "cv_key" not in str(data) and "Private message" not in str(data)


def test_subscriber_series_and_long_periods(client, account, engine, records):
    headers = headers_for(client, account, engine)
    week = client.get(BASE, headers=headers).json()
    subscribers = next(item for item in week["series"] if item["key"] == "subscribers")
    assert subscribers["values"] == [0, 0, 0, 1, 0, 0, 0]
    month = client.get(BASE, params={"days": 30}, headers=headers).json()
    assert len(month["dates"]) == 30 and month["dates"][-1] == "2026-12-08"
    assert month["metrics"]["subscribers"] == {"total": 1, "added": 2}
    assert month["metrics"]["inquiries"] == {"current": 5, "previous": 0}
    quarter = client.get(BASE, params={"days": 90}, headers=headers).json()
    assert all(len(item["values"]) == 90 for item in quarter["series"])


@pytest.mark.parametrize(
    ("role", "series", "pending"),
    [
        ("editor", ["publications"], {"inquiries": None, "applications": None, "drafts": 1}),
        ("marketing", ["subscribers"], {"inquiries": None, "applications": None, "drafts": None}),
        ("recruiter", ["applications"], {"inquiries": None, "applications": 1, "drafts": None}),
    ],
)
def test_sections_follow_permissions(client, account, engine, records, role, series, pending):
    data = client.get(BASE, headers=headers_for(client, account, engine, role)).json()
    assert [item["key"] for item in data["series"]] == series
    assert data["pending"] == pending
    assert {key for key, value in data["metrics"].items() if value is not None} == {
        "editor": {"publications"},
        "marketing": {"subscribers"},
        "recruiter": {"offers", "applications"},
    }[role]
    kinds = {event["kind"] for event in data["activity"]}
    assert (
        kinds
        <= {
            "editor": {"publication"},
            "marketing": {"subscriber", "campaign"},
            "recruiter": {"application", "offer"},
        }[role]
    )
    # Records of other modules never reach a role that cannot open them.
    assert "Private person" not in str(data)
    if role != "recruiter":
        assert "Candidate" not in str(data)
    if role != "marketing":
        assert "active@example.com" not in str(data)
