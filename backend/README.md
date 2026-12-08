# Backend

API and email worker. See the [architecture](../docs/architecture.md) for how they work.

Local administrator setup and recovery: [operations](../docs/architecture.md#exploitation-locale).

## Setup

Requires Python 3.14 and the database from `docker compose up -d db`, run at the project root.

```sh
cp -n .env.example .env
python3.14 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```

## Checks

```sh
ruff check .
ruff format .
pytest          # Uses its own "doelys_test" database on a local server, removed afterwards; never sends emails
```

Real ClamAV integration checks additionally require `RUN_CLAMAV_TESTS=1` and a reachable local scanner in the isolated test network. They are disabled by default in the native invocation above and in the current backend CI job. The CI also compares the FastAPI OpenAPI schema with `docs/api/openapi.json` at the repository root.

## Change the database

Edit `app/models.py`, then generate and review the migration:

```sh
alembic upgrade head
alembic revision --autogenerate -m "describe the change"
```

## Change a dependency

Edit `pyproject.toml`, then update both lock files:

```sh
uv pip compile pyproject.toml --universal --generate-hashes --python-version 3.14 -o requirements.txt
uv pip compile pyproject.toml --group dev -c requirements.txt --universal --generate-hashes --python-version 3.14 -o requirements-dev.txt
```
