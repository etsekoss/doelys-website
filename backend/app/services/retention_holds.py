"""Shared legal-hold checks for scheduled and explicitly requested erasures."""

from sqlalchemy import exists, func, or_, select

from app.models import RetentionHold

RETENTION_LOCK = 73
SCOPES = (
    "contact",
    "application",
    "subscriber",
    "session",
    "audit",
    "email",
    "access_log",
    "capture",
    "backup",
)


def lock(session):
    session.execute(select(func.pg_advisory_xact_lock(RETENTION_LOCK)))


def held(scope, target):
    return exists().where(
        RetentionHold.scope == scope,
        RetentionHold.released_at.is_(None),
        or_(RetentionHold.target_id == "*", RetentionHold.target_id == target),
    )


def is_held(session, scope, target):
    return bool(session.scalar(select(held(scope, str(target)))))
