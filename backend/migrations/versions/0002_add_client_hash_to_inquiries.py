"""add client hash to inquiries"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # The default only fills in the inquiries received before this column existed.
    op.add_column(
        "inquiries", sa.Column("client_hash", sa.Text(), nullable=False, server_default="")
    )
    op.alter_column("inquiries", "client_hash", server_default=None)


def downgrade() -> None:
    op.drop_column("inquiries", "client_hash")
