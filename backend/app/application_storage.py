"""Operator-only erasure and orphan reconciliation; no automatic retention policy."""

import argparse
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_engine
from app.models import JobApplication, OutboxEmail
from app.services import application_files as files
from app.services.careers import CareerError


def erase(session: Session, application_id: UUID, expected_revision: int | None = None) -> None:
    # A committed tombstone blocks downloads before deleting the file. Retry is safe after a crash.
    with session.begin():
        # Match the worker's outbox -> application lock order; no send can start after marking.
        session.execute(
            select(OutboxEmail.id)
            .where(OutboxEmail.application_id == application_id)
            .order_by(OutboxEmail.id)
            .with_for_update()
        ).all()
        record = session.get(JobApplication, application_id, with_for_update=True)
        if record is None:
            return
        if (
            expected_revision is not None
            and record.document_state == "clean"
            and record.revision != expected_revision
        ):
            raise CareerError(409)
        record.document_state = "deleting"
        session.execute(
            OutboxEmail.__table__.delete().where(OutboxEmail.application_id == application_id)
        )
        key = record.cv_key
    files.remove(key)
    with session.begin():
        record = session.get(JobApplication, application_id, with_for_update=True)
        if record is not None and record.document_state == "deleting":
            session.delete(record)


def reconcile(session: Session) -> int:
    with session.begin():
        deleting = list(
            session.scalars(
                select(JobApplication.id).where(JobApplication.document_state == "deleting")
            )
        )
    for application_id in deleting:
        erase(session, application_id)
    with session.begin():
        known = set(session.scalars(select(JobApplication.cv_key)))
    cutoff = (datetime.now(UTC) - timedelta(hours=24)).timestamp()
    removed = 0
    for name in ("quarantine", "documents"):
        folder = files.settings().application_storage_dir / name
        if not folder.exists():
            continue
        for path in folder.glob("*.pdf"):
            try:
                key = UUID(path.stem)
            except ValueError:
                continue
            if key not in known and path.stat().st_mtime < cutoff:
                path.unlink()
                removed += 1
    return removed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["cleanup", "erase"])
    parser.add_argument("--id", type=UUID)
    parser.add_argument("--confirm", action="store_true")
    args = parser.parse_args()
    with Session(get_engine()) as session:
        if args.action == "erase":
            if not args.id or not args.confirm:
                parser.error("erase requires --id and --confirm")
            erase(session, args.id)
            print("Erasure completed.")
        else:
            print(f"Orphan files removed: {reconcile(session)}")


if __name__ == "__main__":
    main()
