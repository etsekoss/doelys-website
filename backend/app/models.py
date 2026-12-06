from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Enum, ForeignKey, Index, MetaData, Text, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

InquiryKind = Literal["contact", "quote"]
InquiryStatus = Literal["new", "in_progress", "closed"]
Locale = Literal["fr", "en"]
EmailKind = Literal["notification", "acknowledgement"]
EmailStatus = Literal["pending", "sent", "failed"]


def choices(name: str, *values: str) -> Enum:
    """Text column restricted to the given values by a CHECK constraint."""
    return Enum(*values, name=name, native_enum=False, create_constraint=True, length=32)


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_name)s",
            "uq": "uq_%(table_name)s_%(column_0_N_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )
    type_annotation_map = {str: Text, datetime: DateTime(timezone=True)}  # noqa: RUF012


class Inquiry(Base):
    """A contact or quote request. This table is the source of truth."""

    __tablename__ = "inquiries"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    kind: Mapped[InquiryKind] = mapped_column(choices("kind", "contact", "quote"))
    status: Mapped[InquiryStatus] = mapped_column(
        choices("status", "new", "in_progress", "closed"), server_default="new"
    )
    locale: Mapped[Locale] = mapped_column(choices("locale", "fr", "en"))
    name: Mapped[str]
    email: Mapped[str] = mapped_column(index=True)
    message: Mapped[str]
    client_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    emails: Mapped[list[OutboxEmail]] = relationship(
        back_populates="inquiry", cascade="all, delete-orphan", passive_deletes=True
    )


class OutboxEmail(Base):
    """An email to send, written in the same transaction as its inquiry."""

    __tablename__ = "outbox_emails"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    inquiry_id: Mapped[UUID] = mapped_column(ForeignKey("inquiries.id", ondelete="CASCADE"))
    kind: Mapped[EmailKind] = mapped_column(choices("kind", "notification", "acknowledgement"))
    status: Mapped[EmailStatus] = mapped_column(
        choices("status", "pending", "sent", "failed"), server_default="pending"
    )
    attempts: Mapped[int] = mapped_column(server_default="0")
    next_attempt_at: Mapped[datetime] = mapped_column(server_default=func.now())
    last_error: Mapped[str | None]
    provider_id: Mapped[str | None]
    sent_at: Mapped[datetime | None]

    inquiry: Mapped[Inquiry] = relationship(back_populates="emails")

    __table_args__ = (
        UniqueConstraint("inquiry_id", "kind"),
        Index(
            "ix_outbox_emails_pending",
            "next_attempt_at",
            postgresql_where=status.column == "pending",
        ),
    )
