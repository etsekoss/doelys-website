"""Operator retention commands. Simulation is the default; erasure requires two opt-ins."""

import argparse
import json
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import RetentionSettings
from app.db import get_engine
from app.models import JobApplication, RetentionHold
from app.services import retention_holds as holds
from app.services.retention import run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("run", "hold", "release"), nargs="?", default="run")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--confirm", action="store_true")
    parser.add_argument("--include-ids", action="store_true")
    parser.add_argument("--scope", choices=holds.SCOPES)
    parser.add_argument("--target", default="*")
    parser.add_argument("--reference")
    parser.add_argument("--hold-id", type=UUID)
    args = parser.parse_args()
    engine = get_engine()
    if args.action == "run":
        if args.apply and (not args.confirm or not RetentionSettings().retention_purge_enabled):
            parser.error("--apply requires --confirm and RETENTION_PURGE_ENABLED=true")
        print(json.dumps(run(engine, apply=args.apply, include_ids=args.include_ids)))
        return
    if not args.confirm:
        parser.error("hold/release require --confirm")
    with Session(engine) as session, session.begin():
        holds.lock(session)
        if args.action == "hold":
            if not args.scope or not args.reference or len(args.reference) > 120:
                parser.error(
                    "hold requires --scope and a case reference "
                    "(max 120 characters, no personal data)"
                )
            if (
                args.scope in ("contact", "application", "subscriber", "session", "audit", "email")
                and args.target != "*"
            ):
                try:
                    args.target = str(UUID(args.target))
                except ValueError:
                    parser.error("this scope requires a UUID target or '*'")
            if args.scope == "application" and args.target != "*":
                row = session.get(JobApplication, UUID(args.target))
                if row is not None and row.document_state == "deleting":
                    parser.error("erasure already started; a hold cannot restore deleted data")
            existing = session.scalar(
                select(RetentionHold).where(
                    RetentionHold.scope == args.scope,
                    RetentionHold.target_id == args.target,
                    RetentionHold.released_at.is_(None),
                )
            )
            if existing is None:
                existing = RetentionHold(
                    scope=args.scope, target_id=args.target, reference=args.reference
                )
                session.add(existing)
                session.flush()
            print(json.dumps({"hold_id": str(existing.id)}))
        else:
            if args.hold_id is None:
                parser.error("release requires --hold-id")
            row = session.get(RetentionHold, args.hold_id, with_for_update=True)
            if row is None:
                parser.error("hold not found")
            row.released_at = row.released_at or datetime.now(UTC)
            print("Hold released.")


if __name__ == "__main__":
    main()
