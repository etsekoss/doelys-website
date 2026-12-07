"""Add newsletter subscribers and campaigns, and generalize the outbox."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None

OLD_KINDS = ("notification", "acknowledgement")
NEW_KINDS = (*OLD_KINDS, "newsletter_confirmation", "campaign", "campaign_test")
OLD_STATUSES = ("pending", "sent", "failed")
NEW_STATUSES = (*OLD_STATUSES, "skipped", "cancelled")
REFERENCES = (
    "(kind IN ('notification', 'acknowledgement')) = (inquiry_id IS NOT NULL)"
    " AND (kind IN ('campaign', 'campaign_test')) = (campaign_id IS NOT NULL)"
    " AND (kind = 'campaign_test') = (to_address IS NOT NULL)"
)


def choices(name: str, *values: str) -> sa.Enum:
    return sa.Enum(*values, name=name, native_enum=False, create_constraint=True, length=32)


def created_at(name: str = "created_at") -> sa.Column:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(value) for value in values)})"


def upgrade() -> None:
    op.create_table(
        "newsletter_subscribers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("locale", choices("locale", "fr", "en"), nullable=False),
        sa.Column(
            "status",
            choices("subscriber_status", "pending", "active", "unsubscribed", "suppressed"),
            server_default="pending",
            nullable=False,
        ),
        sa.Column("consent_version", sa.Text(), nullable=False),
        created_at("consent_at"),
        sa.Column("confirmed_at", sa.DateTime(timezone=True)),
        sa.Column("unsubscribed_at", sa.DateTime(timezone=True)),
        sa.Column("suppressed_at", sa.DateTime(timezone=True)),
        sa.Column(
            "suppression_reason", choices("suppression_reason", "bounce", "complaint", "manual")
        ),
        sa.Column("confirmation_token_hash", sa.Text()),
        sa.Column("confirmation_expires_at", sa.DateTime(timezone=True)),
        sa.Column("confirmation_sent_at", sa.DateTime(timezone=True)),
        sa.Column("client_hash", sa.Text(), nullable=False),
        created_at(),
        created_at("updated_at"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_newsletter_subscribers")),
        sa.UniqueConstraint("email", name=op.f("uq_newsletter_subscribers_email")),
        sa.UniqueConstraint(
            "confirmation_token_hash",
            name=op.f("uq_newsletter_subscribers_confirmation_token_hash"),
        ),
    )
    op.create_index(
        "ix_newsletter_subscribers_status_locale", "newsletter_subscribers", ["status", "locale"]
    )
    op.create_index(
        "ix_newsletter_subscribers_created_at_id", "newsletter_subscribers", ["created_at", "id"]
    )

    op.create_table(
        "newsletter_attempts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("client_hash", sa.Text(), nullable=False),
        created_at(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_newsletter_attempts")),
    )
    op.create_index(
        op.f("ix_newsletter_attempts_client_hash"), "newsletter_attempts", ["client_hash"]
    )
    op.create_index(
        op.f("ix_newsletter_attempts_created_at"), "newsletter_attempts", ["created_at"]
    )

    op.create_table(
        "newsletter_campaigns",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "status",
            choices(
                "campaign_status", "draft", "scheduled", "sending", "paused", "sent", "cancelled"
            ),
            server_default="draft",
            nullable=False,
        ),
        sa.Column("revision", sa.Integer(), server_default="1", nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True)),
        sa.Column("launched_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        created_at(),
        created_at("updated_at"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_newsletter_campaigns")),
    )
    op.create_index(
        "ix_newsletter_campaigns_status_scheduled_at",
        "newsletter_campaigns",
        ["status", "scheduled_at"],
    )
    op.create_index(
        "ix_newsletter_campaigns_created_at_id", "newsletter_campaigns", ["created_at", "id"]
    )

    op.create_table(
        "newsletter_campaign_versions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("campaign_id", sa.Uuid(), nullable=False),
        sa.Column("locale", choices("locale", "fr", "en"), nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("draft", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("snapshot", postgresql.JSONB(astext_type=sa.Text())),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["newsletter_campaigns.id"],
            name=op.f("fk_newsletter_campaign_versions_campaign_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_newsletter_campaign_versions")),
        sa.UniqueConstraint(
            "campaign_id", "locale", name=op.f("uq_newsletter_campaign_versions_campaign_id_locale")
        ),
    )

    # The outbox keeps every existing row: new columns are optional or have a default.
    op.alter_column("outbox_emails", "inquiry_id", existing_type=sa.Uuid(), nullable=True)
    op.add_column("outbox_emails", sa.Column("subscriber_id", sa.Uuid()))
    op.add_column("outbox_emails", sa.Column("campaign_id", sa.Uuid()))
    op.add_column("outbox_emails", sa.Column("locale", sa.String(32)))
    op.create_check_constraint(
        op.f("ck_outbox_emails_locale"), "outbox_emails", "locale IN ('fr', 'en')"
    )
    op.add_column("outbox_emails", sa.Column("to_address", sa.Text()))
    op.add_column(
        "outbox_emails", sa.Column("priority", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column("outbox_emails", sa.Column("secret", sa.Text()))
    op.add_column("outbox_emails", sa.Column("unsubscribe_token_hash", sa.Text()))
    op.add_column("outbox_emails", sa.Column("delivered_at", sa.DateTime(timezone=True)))
    op.create_foreign_key(
        op.f("fk_outbox_emails_subscriber_id"),
        "outbox_emails",
        "newsletter_subscribers",
        ["subscriber_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        op.f("fk_outbox_emails_campaign_id"),
        "outbox_emails",
        "newsletter_campaigns",
        ["campaign_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_unique_constraint(
        op.f("uq_outbox_emails_unsubscribe_token_hash"), "outbox_emails", ["unsubscribe_token_hash"]
    )
    op.create_index(op.f("ix_outbox_emails_subscriber_id"), "outbox_emails", ["subscriber_id"])
    op.create_index(op.f("ix_outbox_emails_provider_id"), "outbox_emails", ["provider_id"])
    op.create_index(
        "ix_outbox_emails_campaign_id_status", "outbox_emails", ["campaign_id", "status"]
    )
    op.create_index(
        "uq_outbox_emails_campaign_subscriber",
        "outbox_emails",
        ["campaign_id", "subscriber_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'campaign'"),
    )
    op.drop_index("ix_outbox_emails_pending", table_name="outbox_emails")
    op.create_index(
        "ix_outbox_emails_pending",
        "outbox_emails",
        ["priority", "next_attempt_at"],
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.drop_constraint(op.f("ck_outbox_emails_kind"), "outbox_emails", type_="check")
    op.create_check_constraint(
        op.f("ck_outbox_emails_kind"), "outbox_emails", in_list("kind", NEW_KINDS)
    )
    op.drop_constraint(op.f("ck_outbox_emails_status"), "outbox_emails", type_="check")
    op.create_check_constraint(
        op.f("ck_outbox_emails_status"), "outbox_emails", in_list("status", NEW_STATUSES)
    )
    op.create_check_constraint(op.f("ck_outbox_emails_references"), "outbox_emails", REFERENCES)

    op.create_table(
        "email_events",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("outbox_id", sa.Uuid()),
        sa.Column("type", sa.Text(), nullable=False),
        created_at("received_at"),
        sa.ForeignKeyConstraint(
            ["outbox_id"],
            ["outbox_emails.id"],
            name=op.f("fk_email_events_outbox_id"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_email_events")),
    )
    op.create_index(op.f("ix_email_events_outbox_id"), "email_events", ["outbox_id"])
    op.create_index(op.f("ix_email_events_received_at"), "email_events", ["received_at"])


def downgrade() -> None:
    op.drop_table("email_events")
    # Newsletter emails cannot exist without the newsletter tables; contact emails are kept.
    op.execute("DELETE FROM outbox_emails WHERE inquiry_id IS NULL")
    op.execute(
        "UPDATE outbox_emails SET status = 'failed' WHERE status IN ('skipped', 'cancelled')"
    )
    op.drop_constraint(op.f("ck_outbox_emails_references"), "outbox_emails", type_="check")
    op.drop_constraint(op.f("ck_outbox_emails_status"), "outbox_emails", type_="check")
    op.create_check_constraint(
        op.f("ck_outbox_emails_status"), "outbox_emails", in_list("status", OLD_STATUSES)
    )
    op.drop_constraint(op.f("ck_outbox_emails_kind"), "outbox_emails", type_="check")
    op.create_check_constraint(
        op.f("ck_outbox_emails_kind"), "outbox_emails", in_list("kind", OLD_KINDS)
    )
    op.drop_index("ix_outbox_emails_pending", table_name="outbox_emails")
    op.create_index(
        "ix_outbox_emails_pending",
        "outbox_emails",
        ["next_attempt_at"],
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.drop_index("uq_outbox_emails_campaign_subscriber", table_name="outbox_emails")
    op.drop_index("ix_outbox_emails_campaign_id_status", table_name="outbox_emails")
    op.drop_index(op.f("ix_outbox_emails_provider_id"), table_name="outbox_emails")
    op.drop_index(op.f("ix_outbox_emails_subscriber_id"), table_name="outbox_emails")
    op.drop_constraint(
        op.f("uq_outbox_emails_unsubscribe_token_hash"), "outbox_emails", type_="unique"
    )
    op.drop_constraint(op.f("fk_outbox_emails_campaign_id"), "outbox_emails", type_="foreignkey")
    op.drop_constraint(op.f("fk_outbox_emails_subscriber_id"), "outbox_emails", type_="foreignkey")
    for column in (
        "delivered_at",
        "unsubscribe_token_hash",
        "secret",
        "priority",
        "to_address",
        "locale",
        "campaign_id",
        "subscriber_id",
    ):
        op.drop_column("outbox_emails", column)
    op.alter_column("outbox_emails", "inquiry_id", existing_type=sa.Uuid(), nullable=False)
    op.drop_table("newsletter_campaign_versions")
    op.drop_table("newsletter_campaigns")
    op.drop_table("newsletter_attempts")
    op.drop_table("newsletter_subscribers")
