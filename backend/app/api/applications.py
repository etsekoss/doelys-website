from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException

from app.api.auth import CurrentSession, Database
from app.models import Locale
from app.schemas.applications import ApplicationCreate, ApplicationReceived, ApplicationTarget
from app.schemas.errors import ErrorResponse
from app.security import hash_client, require_token
from app.services import applications as service
from app.services.application_files import MAX_CV_BYTES
from app.services.careers import CareerError

router = APIRouter(
    tags=["applications"],
    dependencies=[Depends(require_token)],
    responses={
        code: {"model": ErrorResponse} for code in (400, 401, 403, 409, 413, 415, 422, 429, 503)
    },
)
form_schema = ApplicationCreate.model_json_schema()
form_schema["properties"]["cv"] = {
    "type": "string",
    "format": "binary",
    "description": "PDF only, maximum 5 MiB. Structure and ClamAV checks precede acceptance.",
}
form_schema["required"].append("cv")


@router.get("/v1/careers/{locale}/application-target")
def application_target(
    locale: Locale, session: Database, offer_id: UUID | None = None
) -> ApplicationTarget:
    kind = "offer" if offer_id else "spontaneous"
    with session.begin():
        title = service.target(session, kind, locale, offer_id)
    return ApplicationTarget(kind=kind, offer_id=offer_id, title=title)


@router.post(
    "/v1/careers/applications",
    status_code=201,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"multipart/form-data": {"schema": form_schema}},
        }
    },
)
async def submit(
    request: Request, session: Database, network: Annotated[str, Depends(hash_client)]
) -> ApplicationReceived:
    await run_in_threadpool(service.limit_attempt, session, network)
    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise CareerError(415)
    try:
        async with request.form(max_files=1, max_fields=17, max_part_size=16384) as form:
            if any(len(form.getlist(key)) != 1 for key in form):
                raise CareerError(422)
            upload = form.get("cv")
            if not isinstance(upload, UploadFile):
                raise CareerError(422, "invalid_cv", [("cv", "required")])
            raw = {key: value for key, value in form.items() if key != "cv"}
            # Native multipart fields are strings; convert the explicit checkbox and empty UUID.
            raw["privacy"] = raw.get("privacy") in ("true", "on")
            if raw.get("offer_id") == "":
                raw["offer_id"] = None
            try:
                data = ApplicationCreate.model_validate(raw)
            except ValidationError as error:
                fields = [
                    (str(e["loc"][0]) if e["loc"] else "form", e["type"]) for e in error.errors()
                ]
                raise CareerError(422, "validation_error", fields) from error
            content = await upload.read(MAX_CV_BYTES + 1)
            await run_in_threadpool(
                service.receive,
                session,
                data,
                content,
                upload.filename or "",
                upload.content_type or "",
            )
    except HTTPException as error:
        raise CareerError(422, "invalid_upload", [("cv", "invalid_cv")]) from error
    return ApplicationReceived()


@router.get(
    "/v1/admin/careers/applications/{application_id}/cv",
    response_class=FileResponse,
    responses={
        200: {"content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}}},
        404: {"model": ErrorResponse},
    },
)
def download(application_id: UUID, session: Database, current: CurrentSession) -> FileResponse:
    return FileResponse(
        service.document(session, current, application_id),
        media_type="application/pdf",
        filename="cv.pdf",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )
