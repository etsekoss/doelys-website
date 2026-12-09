"""Private recruitment follow-up; status changes and notes never enqueue email."""

from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.application_storage import erase
from app.models import (
    APPLICATION_STATUSES,
    AdminAuditEvent,
    AdminUser,
    ApplicationNote,
    ApplicationStatusEvent,
    JobApplication,
)
from app.schemas.recruitment import (
    ApplicationDetail,
    ApplicationNoteInfo,
    ApplicationPage,
    ApplicationSummary,
    NoteWrite,
    OfferFilter,
    StatusEventInfo,
    StatusWrite,
)
from app.services.auth import AuthContext, require_permission
from app.services.careers import CareerError

PAGE_SIZE = 20


def summary(row):
    return {field: getattr(row, field) for field in ApplicationSummary.model_fields}


def detail(session, row):
    notes = session.execute(
        select(ApplicationNote, AdminUser.username)
        .outerjoin(AdminUser, AdminUser.id == ApplicationNote.actor_id)
        .where(ApplicationNote.application_id == row.id)
        .order_by(ApplicationNote.created_at.desc(), ApplicationNote.id.desc())
    ).all()
    events = session.execute(
        select(ApplicationStatusEvent, AdminUser.username)
        .outerjoin(AdminUser, AdminUser.id == ApplicationStatusEvent.actor_id)
        .where(ApplicationStatusEvent.application_id == row.id)
        .order_by(ApplicationStatusEvent.created_at.desc(), ApplicationStatusEvent.id.desc())
    ).all()
    return ApplicationDetail(
        **summary(row),
        **{
            field: getattr(row, field)
            for field in (
                "revision",
                "updated_at",
                "locale",
                "phone",
                "cover_letter",
                "linkedin",
                "portfolio",
                "desired_role",
                "document_state",
                "privacy_version",
                "privacy_acknowledged_at",
            )
        },
        notes=[
            ApplicationNoteInfo(id=n.id, actor=actor, text=n.text, created_at=n.created_at)
            for n, actor in notes
        ],
        history=[
            StatusEventInfo(
                id=e.id,
                actor=actor,
                previous_status=e.previous_status,
                status=e.status,
                created_at=e.created_at,
            )
            for e, actor in events
        ],
    )


def list_applications(session, current, *, q="", status=None, offer_id=None, kind=None, page=1):
    require_permission(current, "careers")
    filters = [JobApplication.document_state == "clean"]
    if q.strip():
        filters.append(
            or_(
                *(
                    getattr(JobApplication, field).icontains(q.strip(), autoescape=True)
                    for field in ("first_name", "last_name", "email")
                ),
                func.concat(JobApplication.first_name, " ", JobApplication.last_name).icontains(
                    q.strip(), autoescape=True
                ),
                func.concat(JobApplication.last_name, " ", JobApplication.first_name).icontains(
                    q.strip(), autoescape=True
                ),
            )
        )
    if offer_id:
        filters.append(JobApplication.source_offer_id == offer_id)
    if kind:
        filters.append(JobApplication.kind == kind)
    with session.begin():
        counts = dict.fromkeys(APPLICATION_STATUSES, 0)
        counts.update(
            dict(
                session.execute(
                    select(JobApplication.status, func.count())
                    .where(*filters)
                    .group_by(JobApplication.status)
                ).all()
            )
        )
        if status:
            filters.append(JobApplication.status == status)
        total = session.scalar(select(func.count()).select_from(JobApplication).where(*filters))
        rows = session.scalars(
            select(JobApplication)
            .where(*filters)
            .order_by(JobApplication.created_at.desc(), JobApplication.id.desc())
            .offset((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
        ).all()
        offers = session.execute(
            select(JobApplication.source_offer_id, func.min(JobApplication.offer_title))
            .where(
                JobApplication.source_offer_id.is_not(None),
                JobApplication.document_state == "clean",
            )
            .group_by(JobApplication.source_offer_id)
            .order_by(func.min(JobApplication.offer_title))
        ).all()
        return ApplicationPage(
            items=[ApplicationSummary(**summary(row)) for row in rows],
            counts=counts,
            offers=[OfferFilter(id=id, title=title) for id, title in offers],
            total=total,
            page=page,
            page_size=PAGE_SIZE,
        )


def read(session, current, application_id):
    require_permission(current, "careers")
    with session.begin():
        row = session.get(JobApplication, application_id)
        if row is None:
            raise CareerError(404)
        return detail(session, row)


def change(
    session: Session, current: AuthContext, application_id: UUID, data: StatusWrite | NoteWrite
):
    require_permission(current, "careers")
    with session.begin():
        row = session.get(JobApplication, application_id, with_for_update=True)
        if row is None:
            raise CareerError(404)
        if row.document_state != "clean":
            raise CareerError(409, "deleting")
        if row.revision != data.expected_revision:
            raise CareerError(409)
        if isinstance(data, StatusWrite):
            if row.status == data.status:
                return detail(session, row)
            session.add(
                ApplicationStatusEvent(
                    application_id=row.id,
                    actor_id=current.info.user.id,
                    previous_status=row.status,
                    status=data.status,
                )
            )
            row.status = data.status
            row.closed_at = func.now() if data.status == "rejected" else None
            action = "application_status_changed"
        else:
            session.add(
                ApplicationNote(
                    application_id=row.id, actor_id=current.info.user.id, text=data.text
                )
            )
            action = "application_note_added"
        row.revision += 1
        row.updated_at = func.now()
        session.add(AdminAuditEvent(actor_id=current.info.user.id, action=action, target_id=row.id))
        session.flush()
        session.refresh(row)
        return detail(session, row)


def remove(session, current, application_id, revision):
    require_permission(current, "application_deletion")
    with session.begin():
        if session.get(JobApplication, application_id) is None:
            raise CareerError(404)
    try:
        erase(session, application_id, revision)
    except OSError as error:
        raise CareerError(503, "erasure_pending") from error
    with session.begin():
        session.add(
            AdminAuditEvent(
                actor_id=current.info.user.id, action="application_erased", target_id=application_id
            )
        )
