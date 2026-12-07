"""Make DOELYS an institutional author of the organization kind."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()
    # Decision of the project owner: the DOELYS signature is an organization, not a person.
    authors = (
        connection.execute(
            sa.text(
                """
                UPDATE editorial_authors
                SET kind = 'organization', revision = revision + 1
                WHERE name = 'DOELYS' AND kind = 'person'
                RETURNING id
                """
            )
        )
        .scalars()
        .all()
    )
    if not authors:
        return
    # Published versions keep a copy of their author. Only its kind changes: no republication,
    # so publication dates, revisions and texts stay as they are.
    connection.execute(
        sa.text(
            """
            UPDATE publication_translations
            SET published = jsonb_set(published, '{author,kind}', '"organization"')
            WHERE published IS NOT NULL
              AND jsonb_typeof(published->'author') = 'object'
              AND published->'author'->>'id' = ANY(:authors)
            """
        ),
        {"authors": [str(author) for author in authors]},
    )


def downgrade() -> None:
    # A data decision: the column itself belongs to 0006, and its downgrade removes it.
    pass
