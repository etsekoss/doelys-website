"""Add bilingual job offers and the inactive spontaneous-application setting."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "job_offers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("closed_at", sa.DateTime(timezone=True)),
        sa.Column("archived_at", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "job_translations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "offer_id",
            sa.Uuid(),
            sa.ForeignKey("job_offers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "locale",
            sa.Enum(
                "fr", "en", name="locale", native_enum=False, create_constraint=True, length=32
            ),
            nullable=False,
        ),
        sa.Column("draft", postgresql.JSONB(), nullable=False),
        sa.Column("published", postgresql.JSONB()),
        sa.Column("published_slug", sa.Text()),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("offer_id", "locale"),
        sa.UniqueConstraint("locale", "published_slug"),
    )
    settings = op.create_table(
        "career_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("spontaneous_enabled", sa.Boolean(), nullable=False, server_default="false"),
        sa.CheckConstraint("id = 1", name=op.f("ck_career_settings_singleton")),
    )
    op.bulk_insert(settings, [{"id": 1, "revision": 1, "spontaneous_enabled": False}])


def downgrade() -> None:
    op.drop_table("career_settings")
    op.drop_table("job_translations")
    op.drop_table("job_offers")
