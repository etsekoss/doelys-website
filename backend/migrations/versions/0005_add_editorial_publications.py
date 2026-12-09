"""Add editorial drafts, publication snapshots and private media."""

from uuid import NAMESPACE_URL, uuid5

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "editorial_authors",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("bio_fr", sa.Text(), server_default="", nullable=False),
        sa.Column("bio_en", sa.Text(), server_default="", nullable=False),
        sa.Column("revision", sa.Integer(), server_default="1", nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_editorial_authors")),
    )
    op.create_table(
        "editorial_categories",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name_fr", sa.Text(), nullable=False),
        sa.Column("slug_fr", sa.Text(), nullable=False),
        sa.Column("name_en", sa.Text(), server_default="", nullable=False),
        sa.Column("slug_en", sa.Text(), nullable=True),
        sa.Column("revision", sa.Integer(), server_default="1", nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_editorial_categories")),
        sa.UniqueConstraint("slug_en", name=op.f("uq_editorial_categories_slug_en")),
        sa.UniqueConstraint("slug_fr", name=op.f("uq_editorial_categories_slug_fr")),
    )
    op.create_table(
        "editorial_media",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_editorial_media")),
    )
    op.create_table(
        "publications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_publications")),
    )
    op.create_table(
        "publication_translations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("publication_id", sa.Uuid(), nullable=False),
        sa.Column(
            "locale",
            sa.Enum(
                "fr", "en", name="locale", native_enum=False, create_constraint=True, length=32
            ),
            nullable=False,
        ),
        sa.Column("revision", sa.Integer(), server_default="1", nullable=False),
        sa.Column("draft", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "published", postgresql.JSONB(none_as_null=True, astext_type=sa.Text()), nullable=True
        ),
        sa.Column("published_slug", sa.Text(), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("featured", sa.Boolean(), server_default="false", nullable=False),
        sa.ForeignKeyConstraint(
            ["publication_id"],
            ["publications.id"],
            name=op.f("fk_publication_translations_publication_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_publication_translations")),
        sa.UniqueConstraint(
            "locale",
            "published_slug",
            name=op.f("uq_publication_translations_locale_published_slug"),
        ),
        sa.UniqueConstraint(
            "publication_id",
            "locale",
            name=op.f("uq_publication_translations_publication_id_locale"),
        ),
    )
    op.create_index(
        "ix_publication_translations_published_at",
        "publication_translations",
        ["published_at"],
        unique=False,
    )
    op.create_index(
        "uq_publication_featured_locale",
        "publication_translations",
        ["locale"],
        unique=True,
        postgresql_where=sa.text("featured IS true"),
    )
    categories = sa.table(
        "editorial_categories",
        sa.column("id", sa.Uuid()),
        sa.column("name_fr", sa.Text()),
        sa.column("slug_fr", sa.Text()),
    )
    entries = [
        ("Ingénierie des données", "ingenierie-des-donnees"),
        ("Architecture et infrastructures", "architecture-et-infrastructures"),
        ("Intelligence artificielle", "intelligence-artificielle"),
        ("Analyses et perspectives", "analyses-et-perspectives"),
        ("Actualités DOELYS", "actualites-doelys"),
        ("Retours d’expérience", "retours-experience"),
    ]
    op.bulk_insert(
        categories,
        [
            {
                "id": uuid5(NAMESPACE_URL, f"doelys:category:{slug}"),
                "name_fr": name,
                "slug_fr": slug,
            }
            for name, slug in entries
        ],
    )


def downgrade() -> None:
    op.drop_index(
        "uq_publication_featured_locale",
        table_name="publication_translations",
        postgresql_where=sa.text("featured IS true"),
    )
    op.drop_index("ix_publication_translations_published_at", table_name="publication_translations")
    op.drop_table("publication_translations")
    op.drop_table("publications")
    op.drop_table("editorial_media")
    op.drop_table("editorial_categories")
    op.drop_table("editorial_authors")
