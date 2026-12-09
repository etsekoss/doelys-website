"""Add application follow-up and transactional recruitment emails without retrospective sends."""

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None
STATUSES = ("received", "reviewing", "shortlisted", "interview", "selected", "rejected")
OLD_KINDS = (
    "notification",
    "acknowledgement",
    "newsletter_confirmation",
    "campaign",
    "campaign_test",
)
NEW_KINDS = ("application_acknowledgement", "application_notification")
REFERENCES = (
    "(kind IN ('notification', 'acknowledgement')) = (inquiry_id IS NOT NULL)"
    " AND (kind IN ('campaign', 'campaign_test')) = (campaign_id IS NOT NULL)"
    " AND (kind = 'campaign_test') = (to_address IS NOT NULL)"
)


def constraint(table, name, field, values):
    op.create_check_constraint(
        name, table, f"{field} IN ({', '.join(repr(value) for value in values)})"
    )


def upgrade():
    op.drop_constraint(
        op.f("ck_job_applications_application_status"), "job_applications", type_="check"
    )
    constraint("job_applications", "application_status", "status", STATUSES)
    op.add_column(
        "job_applications", sa.Column("revision", sa.Integer(), nullable=False, server_default="1")
    )
    op.add_column(
        "job_applications", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.execute("UPDATE job_applications SET updated_at = created_at")
    op.alter_column("job_applications", "updated_at", nullable=False, server_default=sa.func.now())
    for table in ("application_notes", "application_status_events"):
        columns = [
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "application_id",
                sa.Uuid(),
                sa.ForeignKey("job_applications.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("actor_id", sa.Uuid(), sa.ForeignKey("admin_users.id", ondelete="SET NULL")),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        ]
        if table == "application_notes":
            columns.append(sa.Column("text", sa.Text(), nullable=False))
        else:
            columns.extend(
                [
                    sa.Column(
                        "previous_status",
                        sa.Enum(
                            *STATUSES,
                            name="previous_application_status",
                            native_enum=False,
                            create_constraint=True,
                            length=32,
                        ),
                    ),
                    sa.Column(
                        "status",
                        sa.Enum(
                            *STATUSES,
                            name="application_status",
                            native_enum=False,
                            create_constraint=True,
                            length=32,
                        ),
                        nullable=False,
                    ),
                ]
            )
        op.create_table(table, *columns)
        op.create_index(f"ix_{table}_application_id", table, ["application_id"])
    op.execute(
        "INSERT INTO application_status_events (id, application_id, status, created_at) "
        "SELECT gen_random_uuid(), id, status, created_at FROM job_applications"
    )
    op.add_column(
        "outbox_emails",
        sa.Column(
            "application_id", sa.Uuid(), sa.ForeignKey("job_applications.id", ondelete="CASCADE")
        ),
    )
    op.create_index("ix_outbox_emails_application_id", "outbox_emails", ["application_id"])
    op.create_unique_constraint(
        "uq_outbox_emails_application_id_kind", "outbox_emails", ["application_id", "kind"]
    )
    op.drop_constraint(op.f("ck_outbox_emails_kind"), "outbox_emails", type_="check")
    constraint("outbox_emails", "kind", "kind", OLD_KINDS + NEW_KINDS)
    op.drop_constraint(op.f("ck_outbox_emails_references"), "outbox_emails", type_="check")
    op.create_check_constraint(
        "references",
        "outbox_emails",
        REFERENCES + " AND (kind IN ('application_acknowledgement', 'application_notification'))"
        " = (application_id IS NOT NULL)",
    )


def downgrade():
    op.execute("DELETE FROM outbox_emails WHERE application_id IS NOT NULL")
    op.drop_constraint(op.f("ck_outbox_emails_references"), "outbox_emails", type_="check")
    op.create_check_constraint("references", "outbox_emails", REFERENCES)
    op.drop_constraint(op.f("ck_outbox_emails_kind"), "outbox_emails", type_="check")
    constraint("outbox_emails", "kind", "kind", OLD_KINDS)
    op.drop_column("outbox_emails", "application_id")
    op.drop_table("application_status_events")
    op.drop_table("application_notes")
    op.drop_column("job_applications", "updated_at")
    op.drop_column("job_applications", "revision")
    op.execute("UPDATE job_applications SET status = 'received'")
    op.drop_constraint(
        op.f("ck_job_applications_application_status"), "job_applications", type_="check"
    )
    constraint("job_applications", "application_status", "status", ("received",))
