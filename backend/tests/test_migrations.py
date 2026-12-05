from alembic import command


def test_migrations_match_the_models(migrated_engine, alembic_config):
    command.check(alembic_config)
