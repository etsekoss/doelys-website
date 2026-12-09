"""Add archiving, publication status, author kind, slug redirects and English categories."""

from uuid import NAMESPACE_URL, uuid5

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

# English names provided by the project owner; the English addresses were approved by the owner.
CATEGORY_TRANSLATIONS = [
    ("ingenierie-des-donnees", "Data Engineering", "data-engineering"),
    (
        "architecture-et-infrastructures",
        "Architecture & Infrastructure",
        "architecture-infrastructure",
    ),
    ("intelligence-artificielle", "Artificial Intelligence", "artificial-intelligence"),
    ("analyses-et-perspectives", "Insights & Perspectives", "insights-perspectives"),
    ("actualites-doelys", "DOELYS News", "doelys-news"),
    ("retours-experience", "Lessons Learned", "lessons-learned"),
]


def upgrade() -> None:
    op.add_column(
        "editorial_authors",
        sa.Column(
            "kind",
            sa.Enum(
                "person",
                "organization",
                name="author_kind",
                native_enum=False,
                create_constraint=True,
                length=32,
            ),
            server_default="person",
            nullable=False,
        ),
    )
    op.add_column("publications", sa.Column("archived_at", sa.DateTime(timezone=True)))
    op.add_column("publication_translations", sa.Column("published_revision", sa.Integer()))
    # A published version is current when its draft was not saved again after the snapshot.
    op.execute(
        """
        UPDATE publication_translations
        SET published_revision = CASE
            WHEN updated_at - (published->>'updated_at')::timestamptz < interval '1 second'
            THEN revision ELSE revision - 1 END
        WHERE published IS NOT NULL
        """
    )
    op.create_table(
        "publication_redirects",
        sa.Column(
            "locale",
            sa.Enum(
                "fr", "en", name="locale", native_enum=False, create_constraint=True, length=32
            ),
            nullable=False,
        ),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("publication_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["publication_id"],
            ["publications.id"],
            name=op.f("fk_publication_redirects_publication_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("locale", "slug", name=op.f("pk_publication_redirects")),
    )
    op.create_index(
        op.f("ix_publication_redirects_publication_id"),
        "publication_redirects",
        ["publication_id"],
        unique=False,
    )
    connection = op.get_bind()
    for slug_fr, name_en, slug_en in CATEGORY_TRANSLATIONS:
        # Only fill empty reference categories, and never take an address already in use.
        connection.execute(
            sa.text(
                """
                UPDATE editorial_categories
                SET name_en = :name_en, slug_en = :slug_en, revision = revision + 1
                WHERE id = :id AND name_en = '' AND slug_en IS NULL
                  AND NOT EXISTS (SELECT 1 FROM editorial_categories WHERE slug_en = :slug_en)
                """
            ),
            {
                "id": uuid5(NAMESPACE_URL, f"doelys:category:{slug_fr}"),
                "name_en": name_en,
                "slug_en": slug_en,
            },
        )


def downgrade() -> None:
    connection = op.get_bind()
    for slug_fr, name_en, slug_en in CATEGORY_TRANSLATIONS:
        connection.execute(
            sa.text(
                """
                UPDATE editorial_categories SET name_en = '', slug_en = NULL
                WHERE id = :id AND name_en = :name_en AND slug_en = :slug_en
                """
            ),
            {
                "id": uuid5(NAMESPACE_URL, f"doelys:category:{slug_fr}"),
                "name_en": name_en,
                "slug_en": slug_en,
            },
        )
    op.drop_index(
        op.f("ix_publication_redirects_publication_id"), table_name="publication_redirects"
    )
    op.drop_table("publication_redirects")
    op.drop_column("publication_translations", "published_revision")
    op.drop_column("publications", "archived_at")
    op.drop_column("editorial_authors", "kind")
