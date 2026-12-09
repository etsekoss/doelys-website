"""Add private applications and bounded abuse counters, preserving existing records."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def choice(name, *values):
    return sa.Enum(*values, name=name, native_enum=False, create_constraint=True, length=32)


def upgrade() -> None:
    op.create_table(
        "job_applications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("submission_id", sa.Uuid(), nullable=False),
        sa.Column("request_digest", sa.Text(), nullable=False),
        sa.Column("kind", choice("application_kind", "offer", "spontaneous"), nullable=False),
        sa.Column("offer_id", sa.Uuid(), sa.ForeignKey("job_offers.id", ondelete="SET NULL")),
        sa.Column("source_offer_id", sa.Uuid()),
        *[
            sa.Column(name, sa.Text(), nullable=False)
            for name in (
                "offer_title",
                "first_name",
                "last_name",
                "email",
                "phone",
                "cover_letter",
                "linkedin",
                "portfolio",
                "desired_role",
                "privacy_version",
                "cv_sha256",
            )
        ],
        sa.Column("locale", choice("locale", "fr", "en"), nullable=False),
        sa.Column(
            "privacy_acknowledged_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "status",
            choice("application_status", "received"),
            nullable=False,
            server_default="received",
        ),
        sa.Column("cv_key", sa.Uuid(), nullable=False),
        sa.Column("cv_size", sa.Integer(), nullable=False),
        sa.Column(
            "document_state",
            choice("application_document_state", "clean", "deleting"),
            nullable=False,
            server_default="clean",
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("erase_after", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("submission_id"),
        sa.UniqueConstraint("cv_key"),
    )
    for field in ("offer_id", "created_at", "erase_after"):
        op.create_index(f"ix_job_applications_{field}", "job_applications", [field])
    op.create_table(
        "application_attempts",
        sa.Column("key", sa.Text(), primary_key=True),
        sa.Column("window", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("hits", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_table("application_attempts")
    op.drop_table("job_applications")
