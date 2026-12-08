"""Clean only recognized private captures and closed UTC access-log segments; never backups."""

import re
from datetime import UTC, datetime, timedelta
from uuid import UUID

from app.models import OutboxEmail
from app.services import retention_holds as holds


def clean_files(session, settings, *, now, apply=False, include_ids=False):
    result = {}
    for category, scope, directory, pattern, age in (
        (
            "captures",
            "capture",
            settings.email_capture_dir,
            re.compile(r"[0-9]+-([0-9a-f-]{36})\.eml"),
            timedelta(hours=settings.retention_capture_hours),
        ),
        (
            "access_logs",
            "access_log",
            settings.retention_access_log_dir,
            re.compile(r"access-(\d{4}-\d{2}-\d{2})\.log"),
            timedelta(days=settings.retention_access_days),
        ),
    ):
        ids, protected, deleted = [], [], 0
        if directory is not None and directory.exists():
            for path in sorted(directory.iterdir()):
                match = pattern.fullmatch(path.name)
                if match is None or path.is_symlink() or not path.is_file():
                    continue
                try:
                    if scope == "access_log":
                        end = datetime.strptime(match[1], "%Y-%m-%d").replace(
                            tzinfo=UTC
                        ) + timedelta(days=1)
                    else:
                        end = datetime.fromtimestamp(path.stat().st_mtime, UTC)
                    if end >= now - age:
                        continue
                    with session.begin():
                        holds.lock(session)
                        blocked = holds.is_held(session, scope, path.name)
                        if scope == "capture":
                            email_id = UUID(match[1])
                            blocked = blocked or holds.is_held(session, "email", email_id)
                            email = session.get(OutboxEmail, email_id)
                            if email is not None:
                                blocked = blocked or any(
                                    id is not None and holds.is_held(session, parent_scope, id)
                                    for parent_scope, id in (
                                        ("contact", email.inquiry_id),
                                        ("application", email.application_id),
                                        ("subscriber", email.subscriber_id),
                                    )
                                )
                        if blocked:
                            protected.append(path.name)
                            continue
                        ids.append(path.name)
                        if apply:
                            path.unlink(missing_ok=True)
                            deleted += 1
                except FileNotFoundError, ValueError:
                    continue
        result[category] = {"eligible": len(ids), "held": len(protected), "deleted": deleted}
        if include_ids:
            result[category]["ids"] = ids
    return result
