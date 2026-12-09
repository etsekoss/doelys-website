"""Durable Resend dispatch and event reconciliation; no existing data is rewritten."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("outbox_emails", sa.Column("dispatch_payload", postgresql.JSONB(), nullable=True))
    op.add_column(
        "outbox_emails", sa.Column("dispatch_started_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("outbox_emails", sa.Column("delivery_state", sa.Text(), nullable=True))
    op.add_column(
        "outbox_emails", sa.Column("delivery_event_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("email_events", sa.Column("provider_id", sa.Text(), nullable=True))
    op.add_column(
        "email_events", sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_index("ix_email_events_provider_id", "email_events", ["provider_id"])
    op.create_table(
        "email_transport_state",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column(
            "next_request_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("usage_day", sa.Text(), nullable=False, server_default=""),
        sa.Column("usage_month", sa.Text(), nullable=False, server_default=""),
        sa.Column("daily_requests", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("monthly_requests", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_table("email_transport_state")
    op.drop_index("ix_email_events_provider_id", table_name="email_events")
    for column in ("provider_id", "occurred_at"):
        op.drop_column("email_events", column)
    for column in (
        "dispatch_payload",
        "dispatch_started_at",
        "delivery_state",
        "delivery_event_at",
    ):
        op.drop_column("outbox_emails", column)
