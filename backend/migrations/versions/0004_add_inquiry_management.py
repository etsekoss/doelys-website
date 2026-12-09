"""Add inquiry management audit targets and ordering index.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("admin_audit_events", sa.Column("target_id", sa.Uuid(), nullable=True))
    op.create_index("ix_inquiries_created_at_id", "inquiries", ["created_at", "id"])


def downgrade() -> None:
    op.drop_index("ix_inquiries_created_at_id", table_name="inquiries")
    op.drop_column("admin_audit_events", "target_id")
