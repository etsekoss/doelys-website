import io
from concurrent.futures import ThreadPoolExecutor
from functools import cache
from uuid import uuid4

import pytest
from PIL import Image, PngImagePlugin
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_auth import account as account
from test_auth import admin_configuration as admin_configuration
from test_auth import credentials, sign_in

from app.config import EditorialSettings
from app.models import AdminAuditEvent, AdminUser, PublicationTranslation
from app.services import editorial_media

ADMIN = "/v1/admin/editorial"
PUBLIC = "/v1/editorial"


@pytest.fixture(autouse=True)
def private_storage(monkeypatch, tmp_path):
    monkeypatch.setattr(
        editorial_media,
        "settings",
        cache(lambda: EditorialSettings(_env_file=None, editorial_media_dir=tmp_path)),
    )
    return tmp_path


@pytest.fixture
def signed_in(client, account):
    return credentials(sign_in(client, account))


def png():
    output = io.BytesIO()
    info = PngImagePlugin.PngInfo()
    info.add_text("private-metadata", "must be removed")
    Image.new("RGB", (40, 30), (40, 120, 200)).save(output, "PNG", pnginfo=info)
    return output.getvalue()


@pytest.fixture
def content(client, signed_in):
    author = client.post(
        f"{ADMIN}/authors",
        headers=signed_in,
        json={"name": "Test author", "bio_fr": "Test biography", "bio_en": "Test biography EN"},
    )
    assert author.status_code == 201, author.text
    category = client.post(
        f"{ADMIN}/categories",
        headers=signed_in,
        json={
            "name_fr": "Catégorie de test",
            "slug_fr": "categorie-test",
            "name_en": "Test category",
            "slug_en": "test-category",
        },
    )
    assert category.status_code == 201, category.text
    image = client.post(
        f"{ADMIN}/media",
        headers=signed_in,
        files={"file": ("test.png", png(), "image/png")},
        data={"label": "Test image"},
    )
    assert image.status_code == 201, image.text
    created = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "fr"})
    assert created.status_code == 201, created.text
    return {
        "id": created.json()["id"],
        "author": author.json(),
        "category": category.json(),
        "image": image.json(),
        "draft": {
            "title": "Article de test",
            "slug": "article-test",
            "description": "Description de test",
            "author_id": author.json()["id"],
            "category_id": category.json()["id"],
            "cover_media_id": image.json()["id"],
            "cover_alt": "Image de test",
            "blocks": [{"type": "paragraph", "text": "Contenu de test"}],
        },
    }


def save(client, headers, content, locale="fr", revision=1, **draft):
    return client.put(
        f"{ADMIN}/publications/{content['id']}/{locale}",
        headers=headers,
        json={"expected_revision": revision, "draft": {**content["draft"], **draft}},
    )


def publish(client, headers, content, locale="fr", revision=2, **options):
    return client.post(
        f"{ADMIN}/publications/{content['id']}/{locale}/publish",
        headers=headers,
        json={"expected_revision": revision, "approved": True, **options},
    )


def test_draft_is_private_and_publication_is_a_snapshot(client, signed_in, content):
    assert client.get(f"{PUBLIC}/publications/fr").json()["items"] == []
    assert client.get(f"{PUBLIC}/publications/fr/article-test").status_code == 404
    assert save(client, signed_in, content).status_code == 200
    preview = client.get(f"{ADMIN}/publications/{content['id']}/fr/preview", headers=signed_in)
    assert preview.status_code == 200
    assert preview.json()["title"] == "Article de test"
    assert publish(client, signed_in, content, featured=True).status_code == 200
    public = client.get(f"{PUBLIC}/publications/fr/article-test")
    assert public.status_code == 200, public.text
    assert public.json()["title"] == "Article de test"
    assert public.json()["translations"] == {"fr": "article-test"}
    assert public.headers["cache-control"] == "no-store"
    assert "draft" not in public.text and "media_ids" not in public.json()
    assert (
        save(client, signed_in, content, revision=3, title="Unpublished changes").status_code == 200
    )
    assert client.get(f"{PUBLIC}/publications/fr/article-test").json()["title"] == "Article de test"
    assert (
        client.post(
            f"{ADMIN}/publications/{content['id']}/fr/withdraw",
            headers=signed_in,
            json={"expected_revision": 4},
        ).status_code
        == 200
    )
    assert client.get(f"{PUBLIC}/publications/fr/article-test").status_code == 404
    assert client.get(f"{PUBLIC}/publications/fr").json()["categories"] == []
    assert (
        client.get(f"{ADMIN}/publications/{content['id']}", headers=signed_in).json()[
            "translations"
        ][0]["draft"]["title"]
        == "Unpublished changes"
    )


def test_independent_languages_and_explicit_editorial_approval(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    assert (
        save(
            client,
            signed_in,
            content,
            locale="en",
            revision=0,
            title="English draft",
            slug="english-test",
        ).status_code
        == 200
    )
    path = f"{ADMIN}/publications/{content['id']}/en/publish"
    assert client.post(path, headers=signed_in, json={"expected_revision": 1}).status_code == 422
    assert (
        client.post(
            path, headers=signed_in, json={"expected_revision": 1, "approved": False}
        ).status_code
        == 422
    )
    assert client.get(f"{PUBLIC}/publications/en/english-test").status_code == 404
    assert publish(client, signed_in, content, locale="en", revision=1).status_code == 200
    assert client.get(f"{PUBLIC}/publications/fr/article-test").json()["translations"] == {
        "fr": "article-test",
        "en": "english-test",
    }
    assert (
        client.post(
            f"{ADMIN}/publications/{content['id']}/en/withdraw",
            headers=signed_in,
            json={"expected_revision": 2},
        ).status_code
        == 200
    )
    assert client.get(f"{PUBLIC}/publications/fr/article-test").status_code == 200
    assert client.get(f"{PUBLIC}/publications/en/english-test").status_code == 404


@pytest.mark.parametrize(
    "missing",
    [
        "title",
        "slug",
        "description",
        "author_id",
        "category_id",
        "cover_media_id",
        "cover_alt",
        "blocks",
    ],
)
def test_cannot_publish_incomplete_content(client, signed_in, content, missing):
    value = [] if missing == "blocks" else None if missing.endswith("_id") else ""
    assert save(client, signed_in, content, **{missing: value}).status_code == 200
    assert publish(client, signed_in, content).status_code == 422
    assert client.get(f"{PUBLIC}/publications/fr").json()["total"] == 0


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "data:text/html,test",
        "//example.com/test",
        "/\\example.com",
        "https://user:pass@example.com",
        "https://example.com/\n",
    ],
)
def test_rejects_unsafe_link_protocols(client, signed_in, content, url):
    assert (
        save(
            client, signed_in, content, blocks=[{"type": "link", "text": "Test", "url": url}]
        ).status_code
        == 422
    )


def test_handles_all_supported_blocks_as_data(client, signed_in, content):
    blocks = [
        {"type": "paragraph", "text": "<script>alert('escaped')</script>"},
        {"type": "heading", "level": 2, "text": "Heading"},
        {"type": "list", "items": ["First", "Second"], "ordered": True},
        {"type": "quote", "text": "Quote", "attribution": "Author"},
        {"type": "link", "text": "Link", "url": "https://example.com/path"},
        {"type": "image", "media_id": content["image"]["id"], "alt": "Body image"},
        {"type": "code", "code": "print('<tag>')", "language": "python"},
    ]
    assert save(client, signed_in, content, blocks=blocks).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    assert len(client.get(f"{PUBLIC}/publications/fr/article-test").json()["blocks"]) == 7
    assert (
        save(
            client, signed_in, content, revision=3, blocks=[{"type": "html", "html": "<script>"}]
        ).status_code
        == 422
    )


def test_media_is_reencoded_private_until_published_and_protected_when_used(
    client, signed_in, content
):
    media_id = content["image"]["id"]
    assert client.get(f"{PUBLIC}/media/fr/{media_id}").status_code == 404
    private = client.get(f"{ADMIN}/media/{media_id}", headers=signed_in)
    assert private.status_code == 200
    assert private.headers["content-type"] == "image/webp"
    with Image.open(io.BytesIO(private.content)) as image:
        assert image.size == (40, 30)
        assert "private-metadata" not in image.info
    assert save(client, signed_in, content).status_code == 200
    assert client.delete(f"{ADMIN}/media/{media_id}", headers=signed_in).status_code == 409
    assert publish(client, signed_in, content).status_code == 200
    assert client.get(f"{PUBLIC}/media/fr/{media_id}").status_code == 200
    assert client.get(f"{PUBLIC}/media/en/{media_id}").status_code == 404
    assert save(client, signed_in, content, revision=3, cover_media_id=None).status_code == 200
    assert client.delete(f"{ADMIN}/media/{media_id}", headers=signed_in).status_code == 409
    assert (
        client.post(
            f"{ADMIN}/publications/{content['id']}/fr/withdraw",
            headers=signed_in,
            json={"expected_revision": 4},
        ).status_code
        == 200
    )
    assert client.get(f"{PUBLIC}/media/fr/{media_id}").status_code == 404
    assert client.delete(f"{ADMIN}/media/{media_id}", headers=signed_in).status_code == 204


@pytest.mark.parametrize("data", [b"<svg><script>alert(1)</script></svg>", b"not an image", b""])
def test_rejects_invalid_images(client, signed_in, data, private_storage):
    result = client.post(
        f"{ADMIN}/media",
        headers=signed_in,
        files={"file": ("image.png", data, "image/png")},
        data={"label": "Test"},
    )
    assert result.status_code == 422
    assert not list(private_storage.glob("*.webp"))


def test_body_and_pixel_limits(client, signed_in):
    assert (
        client.post(
            f"{ADMIN}/media",
            headers=signed_in,
            files={"file": ("image.png", b"x" * (5 * 1024 * 1024 + 1), "image/png")},
            data={"label": "Test"},
        ).status_code
        == 413
    )
    output = io.BytesIO()
    Image.new("RGB", (4000, 4000)).save(output, "PNG")
    assert (
        client.post(
            f"{ADMIN}/media",
            headers=signed_in,
            files={"file": ("large.png", output.getvalue(), "image/png")},
            data={"label": "Test"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"{ADMIN}/publications", headers=signed_in, content=b"x" * (512 * 1024 + 1)
        ).status_code
        == 413
    )


@pytest.mark.parametrize(
    "role,allowed", [("editor", True), ("marketing", False), ("recruiter", False)]
)
def test_editorial_permissions_and_csrf(client, signed_in, content, engine, role, allowed):
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = role
    expected = 200 if allowed else 403
    for path in ("authors", "categories", "media", "publications", f"publications/{content['id']}"):
        assert client.get(f"{ADMIN}/{path}", headers=signed_in).status_code == expected
    assert (
        client.post(
            f"{ADMIN}/publications",
            headers={**signed_in, "X-CSRF-Token": ""},
            json={"locale": "fr"},
        ).status_code
        == 403
    )
    assert client.get(f"{ADMIN}/media/{content['image']['id']}").status_code == 401
    assert (
        client.get(
            f"{PUBLIC}/publications/fr", headers={"Authorization": "Bearer invalid"}
        ).status_code
        == 401
    )


def test_revision_conflicts_and_concurrent_saves(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    assert save(client, signed_in, content).status_code == 409
    assert publish(client, signed_in, content, revision=1).status_code == 409

    def write(title):
        return save(client, signed_in, content, revision=2, title=title).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(write, ["First", "Second"])) == [200, 409]


def test_catalog_updates_are_versioned_and_do_not_rewrite_public_snapshot(
    client, signed_in, content
):
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    data = {"name": "Updated author", "expected_revision": 1}
    assert (
        client.put(
            f"{ADMIN}/authors/{content['author']['id']}", headers=signed_in, json=data
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"{ADMIN}/authors/{content['author']['id']}", headers=signed_in, json=data
        ).status_code
        == 409
    )
    assert (
        client.get(f"{PUBLIC}/publications/fr/article-test").json()["author"]["name"]
        == "Test author"
    )


def test_search_filters_pagination_and_unique_featured_selection(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content, featured=True).status_code == 200
    second = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "fr"}).json()
    other = {**content, "id": second["id"]}
    assert (
        save(
            client, signed_in, other, title="Second", slug="second", description="Different text"
        ).status_code
        == 200
    )
    assert publish(client, signed_in, other, featured=True).status_code == 200
    result = client.get(f"{PUBLIC}/publications/fr", params={"page_size": 1}).json()
    assert result["total"] == 2 and result["items"][0]["slug"] == "second"
    assert (
        client.get(f"{PUBLIC}/publications/fr", params={"page_size": 1, "page": 2}).json()["items"][
            0
        ]["featured"]
        is False
    )
    assert (
        client.get(
            f"{PUBLIC}/publications/fr",
            params={"q": "Different", "category": content["category"]["id"]},
        ).json()["total"]
        == 1
    )
    assert client.get(f"{PUBLIC}/publications/fr", params={"q": "%"}).json()["total"] == 0
    assert (
        client.get(f"{PUBLIC}/publications/fr", params={"category": str(uuid4())}).json()["total"]
        == 0
    )
    assert (
        client.get(f"{PUBLIC}/publications/fr", params={"exclude": second["id"]}).json()["total"]
        == 1
    )
    assert save(client, signed_in, other, revision=3, slug="article-test").status_code == 200
    assert publish(client, signed_in, other, revision=4).status_code == 409
    assert client.get(f"{PUBLIC}/publications/fr/second").status_code == 200


def test_sitemap_lists_only_published_translations(client, signed_in, content):
    assert client.get(f"{PUBLIC}/sitemap").json() == []
    assert save(client, signed_in, content).status_code == 200
    assert (
        save(client, signed_in, content, locale="en", revision=0, slug="test-article").status_code
        == 200
    )
    assert client.get(f"{PUBLIC}/sitemap").json() == []
    assert publish(client, signed_in, content).status_code == 200
    entries = client.get(f"{PUBLIC}/sitemap")
    assert entries.status_code == 200 and entries.headers["cache-control"] == "no-store"
    assert [(entry["id"], entry["locale"], entry["slug"]) for entry in entries.json()] == [
        (content["id"], "fr", "article-test")
    ]
    assert set(entries.json()[0]) == {"id", "locale", "slug", "updated_at"}
    assert (
        save(client, signed_in, content, revision=3, slug="unpublished-address").status_code == 200
    )
    assert client.get(f"{PUBLIC}/sitemap").json()[0]["slug"] == "article-test"
    assert (
        client.post(
            f"{ADMIN}/publications/{content['id']}/fr/withdraw",
            headers=signed_in,
            json={"expected_revision": 4},
        ).status_code
        == 200
    )
    assert client.get(f"{PUBLIC}/sitemap").json() == []
    assert (
        client.get(f"{PUBLIC}/sitemap", headers={"Authorization": "Bearer invalid"}).status_code
        == 401
    )


# Editorial workspace: rich text, statuses, archiving, redirects and catalog management.


def blocks_of(client, headers, content, locale="fr"):
    info = client.get(f"{ADMIN}/publications/{content['id']}", headers=headers).json()
    return next(item for item in info["translations"] if item["locale"] == locale)


def test_lot_three_blocks_are_read_as_rich_text(client, signed_in, content):
    legacy = [
        {"type": "paragraph", "text": "Paragraphe historique"},
        {"type": "list", "items": ["Premier", "Second"], "ordered": True},
        {"type": "quote", "text": "Citation", "attribution": "Auteur"},
        {"type": "link", "text": "Contact", "url": "/fr/contact"},
    ]
    assert save(client, signed_in, content, blocks=legacy).status_code == 200
    blocks = blocks_of(client, signed_in, content)["draft"]["blocks"]
    run = {"bold": False, "italic": False, "code": False, "href": None}
    assert blocks[0] == {"type": "paragraph", "content": [{"text": "Paragraphe historique", **run}]}
    assert blocks[1]["items"] == [[{"text": "Premier", **run}], [{"text": "Second", **run}]]
    assert blocks[2]["content"] == [{"text": "Citation", **run}]
    assert blocks[3] == {"type": "link", "text": "Contact", "url": "/fr/contact"}
    assert publish(client, signed_in, content).status_code == 200
    article = client.get(f"{PUBLIC}/publications/fr/article-test").json()
    assert article["blocks"] == blocks


RICH = [
    {
        "type": "paragraph",
        "content": [
            {"text": "Texte "},
            {"text": "gras", "bold": True},
            {"text": " et lien", "italic": True, "href": "https://example.com/a?b=c"},
            {"text": " local", "code": True, "href": "/fr/contact"},
        ],
    },
    {
        "type": "table",
        "caption": "Comparaison",
        "header_row": True,
        "rows": [[[{"text": "Outil"}], [{"text": "Usage"}]], [[{"text": "SQL"}], []]],
    },
    {"type": "code", "code": "select 1;", "language": "sql"},
]


def test_rich_text_and_tables_are_published_as_structured_data(client, signed_in, content):
    assert save(client, signed_in, content, blocks=RICH).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    blocks = client.get(f"{PUBLIC}/publications/fr/article-test").json()["blocks"]
    assert blocks[0]["content"][2]["href"] == "https://example.com/a?b=c"
    assert blocks[1]["rows"][1][1] == []
    search = client.get(f"{PUBLIC}/publications/fr", params={"q": "Outil"}).json()
    assert search["total"] == 1


def paragraph(**run):
    return [{"type": "paragraph", "content": [{"text": "Texte", **run}]}]


@pytest.mark.parametrize(
    "blocks",
    [
        paragraph(href="javascript:alert(1)"),
        paragraph(href="JAVASCRIPT:alert(1)"),
        paragraph(href="data:text/html,<script>alert(1)</script>"),
        paragraph(href="//evil.example"),
        paragraph(href="/\\evil.example"),
        paragraph(href=" https://example.com"),
        paragraph(href="https://user:secret@example.com"),
        paragraph(href="mailto:contact@example.com"),
        paragraph(html="<b>Texte</b>"),
        paragraph(bold="yes"),
        [{"type": "paragraph", "content": [{"text": ""}]}],
        [{"type": "paragraph", "content": [{"text": "Texte\x00"}]}],
        [{"type": "paragraph", "content": [], "html": "<script>alert(1)</script>"}],
        [{"type": "html", "html": "<script>alert(1)</script>"}],
        [{"type": "paragraph", "content": [{"text": "x" * 6001}]}],
        [{"type": "table", "rows": [[[]], [[], []]]}],
        [{"type": "table", "rows": [[[]] * 9]}],
        [{"type": "table", "rows": [[[]]] * 31}],
        [{"type": "table", "rows": []}],
        [{"type": "table", "rows": [[[{"text": "x" * 1001}]]]}],
        [{"type": "list", "items": [[{"text": "Point", "href": "javascript:alert(1)"}]]}],
        [{"type": "image", "media_id": "not-an-id", "alt": "Image"}],
    ],
)
def test_rich_text_rejects_unsafe_or_invalid_content(client, signed_in, content, blocks):
    response = save(client, signed_in, content, blocks=blocks)
    assert response.status_code == 422, response.text
    assert blocks_of(client, signed_in, content)["revision"] == 1


def test_publication_reports_each_missing_field(client, signed_in, content):
    blocks = [
        {"type": "image", "media_id": content["image"]["id"], "alt": " "},
        {"type": "table", "rows": [[[], []]]},
        {"type": "list", "items": [[{"text": "Point"}], []]},
        {"type": "image", "media_id": str(uuid4()), "alt": "Image absente"},
    ]
    assert (
        save(client, signed_in, content, description="", cover_alt="", blocks=blocks).status_code
        == 200
    )
    response = publish(client, signed_in, content)
    assert response.status_code == 422
    assert response.json()["code"] == "publication_incomplete"
    assert {(item["field"], item["code"]) for item in response.json()["fields"]} == {
        ("description", "required"),
        ("cover_alt", "required"),
        ("blocks.0.alt", "required"),
        ("blocks.1", "empty"),
        ("blocks.2", "empty"),
        ("blocks.3.media_id", "required"),
    }


def test_publication_reports_an_address_already_in_use(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    other = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "fr"}).json()
    second = {**content, "id": other["id"]}
    assert save(client, signed_in, second).status_code == 200
    response = publish(client, signed_in, second)
    assert response.status_code == 409
    assert response.json() == {"code": "slug_taken", "fields": [{"field": "slug", "code": "taken"}]}


def test_unchanged_autosave_keeps_the_revision_and_groups_audit_events(
    client, signed_in, content, engine
):
    assert save(client, signed_in, content).json()["translations"][0]["revision"] == 2
    unchanged = save(client, signed_in, content, revision=2)
    assert unchanged.status_code == 200 and unchanged.json()["translations"][0]["revision"] == 2
    assert save(client, signed_in, content, revision=2, title="Titre 2").status_code == 200
    assert save(client, signed_in, content, revision=3, title="Titre 3").status_code == 200
    assert save(client, signed_in, content, revision=3, title="Ancien onglet").status_code == 409
    with Session(engine) as session:
        actions = session.scalars(
            select(AdminAuditEvent.action).where(AdminAuditEvent.target_id == content["id"])
        ).all()
    assert actions.count("publication_draft_saved") == 1


def test_status_follows_the_draft_and_its_publication(client, signed_in, content):
    def status():
        return blocks_of(client, signed_in, content)["status"]

    assert status() == "draft"
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    assert status() == "published"
    assert save(client, signed_in, content, revision=3).json()["translations"][0]["revision"] == 3
    assert status() == "published"
    assert save(client, signed_in, content, revision=3, title="Nouveau titre").status_code == 200
    assert status() == "changed"
    listed = client.get(f"{ADMIN}/publications", headers=signed_in, params={"status": "changed"})
    assert [item["id"] for item in listed.json()["items"]] == [content["id"]]
    assert listed.json()["items"][0]["translations"][0]["status"] == "changed"
    assert publish(client, signed_in, content, revision=4).status_code == 200
    assert status() == "published"


def test_a_changed_address_permanently_leads_to_the_current_one(client, signed_in, content):
    def target(slug):
        response = client.get(f"{PUBLIC}/redirects/fr/{slug}")
        return response.json()["slug"] if response.status_code == 200 else response.status_code

    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    assert target("article-test") == 404
    assert save(client, signed_in, content, revision=3, slug="nouvelle-adresse").status_code == 200
    # A draft address change has no public effect until it is published.
    assert target("article-test") == 404
    assert publish(client, signed_in, content, revision=4).status_code == 200
    assert client.get(f"{PUBLIC}/publications/fr/article-test").status_code == 404
    assert target("article-test") == "nouvelle-adresse"
    assert save(client, signed_in, content, revision=5, slug="troisieme-adresse").status_code == 200
    assert publish(client, signed_in, content, revision=6).status_code == 200
    # Every former address leads directly to the current one, without chains.
    assert target("article-test") == "troisieme-adresse"
    assert target("nouvelle-adresse") == "troisieme-adresse"
    redirects = client.get(f"{ADMIN}/publications/{content['id']}", headers=signed_in).json()
    assert redirects["redirects"] == [
        {"locale": "fr", "slug": "article-test"},
        {"locale": "fr", "slug": "nouvelle-adresse"},
    ]
    listing = client.get(f"{ADMIN}/publications", headers=signed_in).json()["items"]
    assert listing[0]["redirects"] == 2
    assert client.get(f"{PUBLIC}/redirects/en/article-test").status_code == 404
    # Another publication may reuse a former address: the live address wins.
    other = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "fr"}).json()
    second = {**content, "id": other["id"]}
    assert save(client, signed_in, second).status_code == 200
    assert publish(client, signed_in, second).status_code == 200
    assert target("article-test") == 404
    assert client.get(f"{PUBLIC}/publications/fr/article-test").json()["id"] == other["id"]
    withdraw = client.post(
        f"{ADMIN}/publications/{content['id']}/fr/withdraw",
        headers=signed_in,
        json={"expected_revision": 7},
    )
    assert withdraw.status_code == 200
    assert target("nouvelle-adresse") == 404


def test_archiving_restoring_and_deleting_a_publication(client, signed_in, content, engine):
    publication = f"{ADMIN}/publications/{content['id']}"
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content, featured=True).status_code == 200
    refused = client.delete(publication, headers=signed_in)
    assert refused.status_code == 409 and refused.json()["code"] == "not_archived"
    archived = client.post(f"{publication}/archive", headers=signed_in)
    assert archived.status_code == 200 and archived.json()["archived_at"]
    version = archived.json()["translations"][0]
    assert version["status"] == "archived" and version["published_slug"] is None
    assert not version["featured"]
    assert client.get(f"{PUBLIC}/publications/fr/article-test").status_code == 404
    assert client.get(f"{PUBLIC}/sitemap").json() == []
    assert save(client, signed_in, content, revision=3).json()["code"] == "archived"
    assert publish(client, signed_in, content, revision=3).json()["code"] == "archived"
    listing = client.get(f"{ADMIN}/publications", headers=signed_in).json()
    assert listing["items"] == []
    listing = client.get(f"{ADMIN}/publications", headers=signed_in, params={"status": "archived"})
    assert [item["id"] for item in listing.json()["items"]] == [content["id"]]
    restored = client.post(f"{publication}/restore", headers=signed_in)
    assert restored.json()["archived_at"] is None
    assert restored.json()["translations"][0]["status"] == "draft"
    assert restored.json()["translations"][0]["draft"]["title"] == "Article de test"
    assert client.post(f"{publication}/archive", headers=signed_in).status_code == 200
    assert client.delete(publication, headers=signed_in).status_code == 204
    assert client.get(publication, headers=signed_in).status_code == 404
    # Images stay in the library and can still be reused or deleted separately.
    images = client.get(f"{ADMIN}/media", headers=signed_in).json()
    assert [image["id"] for image in images] == [content["image"]["id"]]
    with Session(engine) as session:
        actions = set(
            session.scalars(
                select(AdminAuditEvent.action).where(AdminAuditEvent.target_id == content["id"])
            )
        )
    assert {"publication_archived", "publication_restored", "publication_deleted"} <= actions


def test_only_administrators_delete_publications(client, signed_in, content, engine):
    publication = f"{ADMIN}/publications/{content['id']}"
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = "editor"
    # Editors keep archiving and restoring; permanent deletion is refused.
    assert client.post(f"{publication}/archive", headers=signed_in).status_code == 200
    assert client.delete(publication, headers=signed_in).status_code == 403
    assert client.post(f"{publication}/restore", headers=signed_in).status_code == 200
    assert client.post(f"{publication}/archive", headers=signed_in).status_code == 200
    assert client.get(publication, headers=signed_in).status_code == 200
    with Session(engine) as session, session.begin():
        session.scalar(select(AdminUser)).role = "admin"
    assert client.delete(publication, headers=signed_in).status_code == 204


def test_featuring_is_exclusive_in_each_language(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    other = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "fr"}).json()
    second = {**content, "id": other["id"]}
    assert save(client, signed_in, second, slug="second-article").status_code == 200

    def feature(item, featured=True):
        return client.post(
            f"{ADMIN}/publications/{item['id']}/fr/feature",
            headers=signed_in,
            json={"featured": featured},
        )

    assert feature(second).json()["code"] == "not_published"
    assert publish(client, signed_in, second).status_code == 200
    assert feature(content).json()["translations"][0]["featured"]
    assert feature(second).json()["translations"][0]["featured"]
    assert not blocks_of(client, signed_in, content)["featured"]
    first = client.get(f"{PUBLIC}/publications/fr").json()["items"][0]
    assert first["id"] == other["id"] and first["featured"]
    assert not feature(second, featured=False).json()["translations"][0]["featured"]
    # Featuring changes neither the draft revision nor the publication status.
    assert blocks_of(client, signed_in, content)["status"] == "published"


def test_only_unused_authors_and_categories_can_be_deleted(client, signed_in, content):
    assert save(client, signed_in, content).status_code == 200
    authors = client.get(f"{ADMIN}/authors", headers=signed_in).json()
    assert [author["usage"] for author in authors] == [1]
    used = client.delete(f"{ADMIN}/authors/{content['author']['id']}", headers=signed_in)
    assert used.status_code == 409 and used.json()["code"] == "in_use"
    used = client.delete(f"{ADMIN}/categories/{content['category']['id']}", headers=signed_in)
    assert used.status_code == 409 and used.json()["code"] == "in_use"
    spare = client.post(
        f"{ADMIN}/authors", headers=signed_in, json={"name": "DOELYS", "kind": "organization"}
    ).json()
    assert spare["usage"] == 0 and spare["kind"] == "organization"
    assert client.delete(f"{ADMIN}/authors/{spare['id']}", headers=signed_in).status_code == 204
    assert client.delete(f"{ADMIN}/authors/{spare['id']}", headers=signed_in).status_code == 404
    # A published snapshot still counts as a use after the draft changes its category.
    assert publish(client, signed_in, content).status_code == 200
    replacement = client.post(
        f"{ADMIN}/categories",
        headers=signed_in,
        json={"name_fr": "Autre catégorie", "slug_fr": "autre-categorie"},
    ).json()
    assert (
        save(client, signed_in, content, revision=3, category_id=replacement["id"]).status_code
        == 200
    )
    used = client.delete(f"{ADMIN}/categories/{content['category']['id']}", headers=signed_in)
    assert used.status_code == 409


def test_author_kind_is_part_of_the_published_snapshot(client, signed_in, content, engine):
    author = content["author"]
    updated = client.put(
        f"{ADMIN}/authors/{author['id']}",
        headers=signed_in,
        json={"name": "DOELYS", "kind": "organization", "expected_revision": author["revision"]},
    )
    assert updated.status_code == 200
    assert save(client, signed_in, content).status_code == 200
    assert publish(client, signed_in, content).status_code == 200
    public = client.get(f"{PUBLIC}/publications/fr/article-test").json()
    assert public["author"]["kind"] == "organization"
    with Session(engine) as session, session.begin():
        row = session.scalar(select(PublicationTranslation))
        row.published = {**row.published, "author": {**row.published["author"]}}
        del row.published["author"]["kind"]
    # Snapshots published before author kinds existed describe a person.
    assert client.get(f"{PUBLIC}/publications/fr/article-test").json()["author"]["kind"] == "person"
    invalid = client.post(
        f"{ADMIN}/authors", headers=signed_in, json={"name": "Robot", "kind": "robot"}
    )
    assert invalid.status_code == 422


def test_administration_list_is_searchable_and_filtered(client, signed_in, content):
    assert save(client, signed_in, content, title="Pipeline de données").status_code == 200
    other = client.post(f"{ADMIN}/publications", headers=signed_in, json={"locale": "en"}).json()
    second = {**content, "id": other["id"]}
    assert save(client, signed_in, second, locale="en", title="AI review").status_code == 200

    def ids(**params):
        response = client.get(f"{ADMIN}/publications", headers=signed_in, params=params)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["items"]]

    assert set(ids()) == {content["id"], other["id"]}
    assert ids(q="pipeline") == [content["id"]]
    assert ids(q="%") == []
    assert ids(locale="en") == [other["id"]]
    assert set(ids(category=content["category"]["id"])) == {content["id"], other["id"]}
    assert ids(category=str(uuid4())) == []
    assert set(ids(status="draft")) == {content["id"], other["id"]}
    assert ids(status="published") == []
    assert (
        client.get(
            f"{ADMIN}/publications", headers=signed_in, params={"status": "unknown"}
        ).status_code
        == 422
    )
    summary = client.get(f"{ADMIN}/publications", headers=signed_in).json()["items"]
    item = next(entry for entry in summary if entry["id"] == content["id"])
    assert item["translations"][0]["category_id"] == content["category"]["id"]
