"""Add retention anchors and operator legal holds without purging or dating old closures."""

import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade():
    for table, field in (
        ("inquiries", "closed_at"),
        ("job_applications", "closed_at"),
        ("outbox_emails", "completed_at"),
    ):
        op.add_column(table, sa.Column(field, sa.DateTime(timezone=True), nullable=True))
        op.create_index(f"ix_{table}_{field}", table, [field])
    # sent_at is an existing factual timestamp. Unknown historical closure/failure dates stay NULL.
    op.execute("UPDATE outbox_emails SET completed_at = sent_at WHERE status = 'sent'")
    op.create_table(
        "newsletter_exclusions",
        sa.Column("email", sa.Text(), primary_key=True),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_table(
        "retention_holds",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("scope", sa.Text(), nullable=False),
        sa.Column("target_id", sa.Text(), nullable=False, server_default="*"),
        sa.Column("reference", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("released_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_retention_holds_scope", "retention_holds", ["scope"])


def downgrade():
    op.drop_table("retention_holds")
    op.drop_table("newsletter_exclusions")
    for table, field in (
        ("outbox_emails", "completed_at"),
        ("job_applications", "closed_at"),
        ("inquiries", "closed_at"),
    ):
        op.drop_column(table, field)
