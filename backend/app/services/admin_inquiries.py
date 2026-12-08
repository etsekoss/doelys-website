"""Read private inquiries and update their processing status without sending emails."""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AdminAuditEvent, Inquiry, InquiryKind, InquiryStatus
from app.schemas.admin_inquiries import (
    InquiryDetail,
    InquiryPage,
    InquiryStatusUpdate,
    InquirySummary,
)
from app.services.auth import AuthContext, require_permission


class InquiryError(Exception):
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        super().__init__("Inquiry operation refused")


def list_inquiries(
    session: Session,
    current: AuthContext,
    page: int,
    page_size: int,
    status: InquiryStatus | None,
    kind: InquiryKind | None,
) -> InquiryPage:
    require_permission(current, "inquiries")
    filters = []
    if status is not None:
        filters.append(Inquiry.status == status)
    if kind is not None:
        filters.append(Inquiry.kind == kind)
    with session.begin():
        total = session.scalar(select(func.count()).select_from(Inquiry).where(*filters))
        rows = session.scalars(
            select(Inquiry)
            .where(*filters)
            .order_by(Inquiry.created_at.desc(), Inquiry.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return InquiryPage(
            items=[InquirySummary.model_validate(row) for row in rows],
            total=total,
            page=page,
            page_size=page_size,
        )


def read_inquiry(session: Session, current: AuthContext, inquiry_id: UUID) -> InquiryDetail:
    require_permission(current, "inquiries")
    with session.begin():
        inquiry = session.get(Inquiry, inquiry_id)
        if inquiry is None:
            raise InquiryError(404)
        return InquiryDetail.model_validate(inquiry)


def update_status(
    session: Session, current: AuthContext, inquiry_id: UUID, data: InquiryStatusUpdate
) -> InquiryDetail:
    require_permission(current, "inquiries")
    with session.begin():
        inquiry = session.scalar(select(Inquiry).where(Inquiry.id == inquiry_id).with_for_update())
        if inquiry is None:
            raise InquiryError(404)
        if inquiry.status != data.status:
            if inquiry.status != data.expected_status:
                raise InquiryError(409)
            inquiry.status = data.status
            inquiry.closed_at = func.now() if data.status == "closed" else None
            session.add(
                AdminAuditEvent(
                    actor_id=current.info.user.id,
                    action="inquiry_status_changed",
                    target_id=inquiry.id,
                )
            )
        return InquiryDetail.model_validate(inquiry)
