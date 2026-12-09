"""Private editorial storage: decode, orient and re-encode uploads before retaining them."""

import io
import os
import warnings
from functools import cache
from pathlib import Path
from uuid import UUID, uuid4

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.config import EditorialSettings
from app.models import (
    EditorialMedia,
    Locale,
    NewsletterCampaignVersion,
    OutboxEmail,
    PublicationTranslation,
)
from app.schemas.editorial import MediaInfo
from app.services.auth import AuthContext, require_permission
from app.services.editorial import EditorialError, audit

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 12_000_000
settings = cache(EditorialSettings)


def path_for(media_id: UUID) -> Path:
    return settings().editorial_media_dir / f"{media_id}.webp"


def encode_image(data: bytes) -> tuple[bytes, int, int]:
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise EditorialError(413 if data else 422)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
                if (
                    image.width * image.height > MAX_IMAGE_PIXELS
                    or max(image.size) > 6000
                    or getattr(image, "n_frames", 1) != 1
                ):
                    raise EditorialError(422)
                image.load()
                oriented = ImageOps.exif_transpose(image)
                # A new image drops EXIF, ICC, comments and other source metadata.
                converted = oriented.convert("RGBA" if "A" in oriented.getbands() else "RGB")
                clean = Image.new(converted.mode, converted.size)
                clean.paste(converted)
                clean.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
                output = io.BytesIO()
                clean.save(output, "WEBP", quality=85, method=4)
                return output.getvalue(), clean.width, clean.height
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ) as error:
        raise EditorialError(422) from error


def upload_media(session: Session, current: AuthContext, data: bytes, label: str) -> MediaInfo:
    require_permission(current, "media")
    if not label.strip() or len(label) > 120 or any(ord(char) < 32 for char in label):
        raise EditorialError(422)
    encoded, width, height = encode_image(data)
    media_id = uuid4()
    path = path_for(media_id)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o750)
    temporary = path.with_suffix(".part")
    try:
        with temporary.open("xb") as target:
            target.write(encoded)
        os.replace(temporary, path)
        with session.begin():
            media = EditorialMedia(
                id=media_id, label=label.strip(), width=width, height=height, size=len(encoded)
            )
            session.add(media)
            session.flush()
            audit(session, current, "editorial_media_uploaded", media_id)
            return MediaInfo.model_validate(media)
    except Exception:
        temporary.unlink(missing_ok=True)
        path.unlink(missing_ok=True)
        raise


def list_media(session: Session, current: AuthContext) -> list[MediaInfo]:
    require_permission(current, "media")
    with session.begin():
        return [
            MediaInfo.model_validate(media)
            for media in session.scalars(
                select(EditorialMedia)
                .order_by(EditorialMedia.created_at.desc(), EditorialMedia.id.desc())
                .limit(1000)
            )
        ]


def media_path(
    session: Session,
    media_id: UUID,
    *,
    current: AuthContext | None = None,
    locale: Locale | None = None,
) -> Path:
    if current is not None:
        require_permission(current, "media")
    with session.begin():
        if current is None:
            reference = session.scalar(
                select(PublicationTranslation.id)
                .where(
                    PublicationTranslation.locale == locale,
                    PublicationTranslation.published.is_not(None),
                    PublicationTranslation.published["media_ids"].contains([str(media_id)]),
                )
                .limit(1)
            )
            if reference is None:
                raise EditorialError(404)
        if session.get(EditorialMedia, media_id) is None or not path_for(media_id).is_file():
            raise EditorialError(404)
    return path_for(media_id)


def remove_media(session: Session, current: AuthContext, media_id: UUID) -> None:
    require_permission(current, "media")
    with session.begin():
        session.execute(select(func.pg_advisory_xact_lock(32)))
        if session.get(EditorialMedia, media_id) is None:
            raise EditorialError(404)
        reference = session.scalar(
            select(PublicationTranslation.id)
            .where(
                or_(
                    PublicationTranslation.draft.contains({"cover_media_id": str(media_id)}),
                    PublicationTranslation.draft.contains(
                        {"blocks": [{"media_id": str(media_id)}]}
                    ),
                    PublicationTranslation.published["media_ids"].contains([str(media_id)]),
                )
            )
            .limit(1)
        )
        # Newsletter drafts and frozen campaigns keep their images too.
        campaign = session.scalar(
            select(NewsletterCampaignVersion.id)
            .where(
                or_(
                    NewsletterCampaignVersion.draft.contains(
                        {"blocks": [{"media_id": str(media_id)}]}
                    ),
                    NewsletterCampaignVersion.snapshot["media_ids"].contains([str(media_id)]),
                )
            )
            .limit(1)
        )
        tested = session.scalar(
            select(OutboxEmail.id)
            .where(
                OutboxEmail.kind == "campaign_test",
                OutboxEmail.content_snapshot.contains({"blocks": [{"media_id": str(media_id)}]}),
            )
            .limit(1)
        )
        if reference is not None or campaign is not None or tested is not None:
            raise EditorialError(409)
        session.execute(delete(EditorialMedia).where(EditorialMedia.id == media_id))
        audit(session, current, "editorial_media_removed", media_id)
    path_for(media_id).unlink(missing_ok=True)
