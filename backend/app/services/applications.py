"""Receive validated applications and queue their transactional notifications atomically."""

import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import (
    ApplicationAttempt,
    ApplicationStatusEvent,
    CareerSettings,
    JobApplication,
    JobOffer,
    JobTranslation,
)
from app.schemas.applications import ApplicationCreate
from app.security import get_settings
from app.services import application_files as files
from app.services.application_emails import enqueue
from app.services.auth import AuthContext, require_permission
from app.services.careers import CareerError


def digest(value: str) -> str:
    return hmac.new(
        get_settings().api_token.get_secret_value().encode(), value.encode(), hashlib.sha256
    ).hexdigest()


def limit_attempt(session: Session, network: str, email: str | None = None) -> None:
    config = files.settings()
    current = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    limits = (
        [(f"email:{email}", config.applications_per_hour)]
        if email
        else [
            (f"network:{network}", config.applications_per_hour),
            ("global", config.applications_global_per_hour),
        ]
    )
    exceeded = False
    with session.begin():
        session.execute(
            delete(ApplicationAttempt).where(
                ApplicationAttempt.window < current - timedelta(days=1)
            )
        )
        for value, maximum in limits:
            statement = insert(ApplicationAttempt).values(key=digest(value), window=current, hits=1)
            hits = session.scalar(
                statement.on_conflict_do_update(
                    index_elements=["key", "window"], set_={"hits": ApplicationAttempt.hits + 1}
                ).returning(ApplicationAttempt.hits)
            )
            exceeded |= hits > maximum
    if exceeded:
        raise CareerError(429)


def target(session: Session, kind: str, locale: str, offer_id: UUID | None) -> str:
    if kind == "spontaneous":
        settings = session.get(CareerSettings, 1, with_for_update=True)
        if not settings.spontaneous_enabled:
            raise CareerError(409, "applications_closed")
        return ""
    offer = session.get(JobOffer, offer_id, with_for_update=True)
    version = session.scalar(
        select(JobTranslation).where(
            JobTranslation.offer_id == offer_id, JobTranslation.locale == locale
        )
    )
    if (
        not offer
        or offer.closed_at
        or offer.archived_at
        or not version
        or version.published is None
    ):
        raise CareerError(409, "applications_closed")
    return version.published["title"]


def receive(
    session: Session, data: ApplicationCreate, content: bytes, filename: str, content_type: str
) -> None:
    signature = digest(
        json.dumps(data.model_dump(mode="json"), sort_keys=True)
        + hashlib.sha256(content).hexdigest()
    )
    with session.begin():
        existing = session.scalar(
            select(JobApplication).where(JobApplication.submission_id == data.submission_id)
        )
        if existing:
            if existing.request_digest != signature or existing.document_state != "clean":
                raise CareerError(409, "submission_conflict")
            return
        target(session, data.kind, data.locale, data.offer_id)
    limit_attempt(session, "", data.email.lower())
    key, sha256 = files.prepare(content, filename, content_type)
    retained = False
    try:
        with session.begin():
            # Serializes only this random submission ID; duplicate uploads cannot create two rows.
            session.execute(
                select(func.pg_advisory_xact_lock(data.submission_id.int % (2**63 - 1)))
            )
            existing = session.scalar(
                select(JobApplication).where(JobApplication.submission_id == data.submission_id)
            )
            if existing:
                if existing.request_digest != signature or existing.document_state != "clean":
                    raise CareerError(409, "submission_conflict")
                return
            title = target(session, data.kind, data.locale, data.offer_id)
            values = data.model_dump(exclude={"privacy", "website", "submission_id"})
            application = JobApplication(
                id=uuid4(),
                submission_id=data.submission_id,
                request_digest=signature,
                source_offer_id=data.offer_id,
                offer_title=title,
                cv_key=key,
                cv_size=len(content),
                cv_sha256=sha256,
                **values,
            )
            session.add(application)
            session.flush()
            session.add(ApplicationStatusEvent(application_id=application.id, status="received"))
            enqueue(session, application)
        retained = True
    finally:
        if not retained:
            files.remove(key)


def document(session: Session, current: AuthContext, application_id: UUID):
    require_permission(current, "careers")
    with session.begin():
        record = session.get(JobApplication, application_id)
        if record is None or record.document_state != "clean":
            raise CareerError(404)
        path = files.path_for(record.cv_key)
        if not path.is_file():
            raise CareerError(404)
        return path
