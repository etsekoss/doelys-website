"""Freeze queued test emails without changing existing contact or campaign records."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("outbox_emails", sa.Column("content_snapshot", postgresql.JSONB()))
    # Older test rows have no historical copy: preserve the version available at migration time.
    op.execute(
        "UPDATE outbox_emails AS email SET content_snapshot = "
        "COALESCE(version.snapshot, version.draft) "
        "FROM newsletter_campaign_versions AS version "
        "WHERE email.kind = 'campaign_test' AND email.campaign_id = version.campaign_id "
        "AND email.locale = version.locale"
    )


def downgrade() -> None:
    op.drop_column("outbox_emails", "content_snapshot")
