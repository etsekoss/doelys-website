"""Private-document erasure and orphan reconciliation, shared with retention housekeeping."""

import argparse
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import Text, select
from sqlalchemy.orm import Session

from app.db import get_engine
from app.models import JobApplication, OutboxEmail
from app.services import application_files as files
from app.services import retention_holds as holds
from app.services.careers import CareerError


def erase(
    session: Session, application_id: UUID, expected_revision: int | None = None, eligible=None
) -> bool:
    # A committed tombstone blocks downloads before deleting the file. Retry is safe after a crash.
    with session.begin():
        holds.lock(session)
        # Match the worker's outbox -> application lock order; no send can start after marking.
        session.execute(
            select(OutboxEmail.id)
            .where(OutboxEmail.application_id == application_id)
            .order_by(OutboxEmail.id)
            .with_for_update()
        ).all()
        record = session.get(JobApplication, application_id, with_for_update=True)
        if record is None:
            return False
        if holds.is_held(session, "application", application_id) or session.scalar(
            select(OutboxEmail.id)
            .where(
                OutboxEmail.application_id == application_id,
                holds.held("email", OutboxEmail.id.cast(Text)),
            )
            .limit(1)
        ):
            raise CareerError(409, "retention_hold")
        if record.document_state == "clean" and eligible is not None and not eligible(record):
            return False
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
    with session.begin():
        holds.lock(session)
        record = session.get(JobApplication, application_id, with_for_update=True)
        if record is not None and record.document_state == "deleting":
            if holds.is_held(session, "application", application_id):
                raise CareerError(409, "retention_hold")
            files.remove(key)
            session.delete(record)
    return True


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
