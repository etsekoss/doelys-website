import logging
from collections.abc import Awaitable, Callable
from http import HTTPStatus
from typing import Annotated

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from starlette.exceptions import HTTPException

from app.api import inquiries
from app.db import get_session
from app.schemas.errors import ErrorResponse, FieldError

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MAX_BODY_BYTES = 32 * 1024

# No CORS middleware: only the Next.js server calls this API, never a browser.
app = FastAPI(title="DOELYS API")
app.include_router(inquiries.router)


@app.middleware("http")
async def limit_body_size(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    length = request.headers.get("Content-Length")
    if request.method == "POST" and length is None:
        return error_response(411, "length_required")
    if length and int(length) > MAX_BODY_BYTES:
        return error_response(413, "content_too_large")
    return await call_next(request)


@app.get("/health", responses={503: {"model": ErrorResponse}})
def health(session: Annotated[Session, Depends(get_session)]) -> dict[str, str]:
    session.execute(select(1))
    return {"status": "ok"}


def error_response(status: int, code: str, fields: list[FieldError] | None = None) -> JSONResponse:
    return JSONResponse(ErrorResponse(code=code, fields=fields or []).model_dump(), status)


@app.exception_handler(RequestValidationError)
def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [
        FieldError(field=".".join(p for p in e["loc"][1:] if isinstance(p, str)), code=e["type"])
        for e in exc.errors()
    ]
    logger.warning("Invalid request: %s", ", ".join(f"{f.field} {f.code}" for f in fields))
    return error_response(422, "validation_error", fields)


@app.exception_handler(HTTPException)
def handle_http_error(_: Request, exc: HTTPException) -> JSONResponse:
    return error_response(exc.status_code, HTTPStatus(exc.status_code).name.lower())


@app.exception_handler(OperationalError)
def handle_database_unavailable(_: Request, exc: OperationalError) -> JSONResponse:
    logger.error("Database unavailable: %s", exc)
    return error_response(503, "service_unavailable")


@app.exception_handler(Exception)
def handle_unexpected_error(_: Request, __: Exception) -> JSONResponse:
    return error_response(500, "internal_server_error")
