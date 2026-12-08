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

from app.access_logging import configure as configure_access_logging
from app.api import (
    admin_inquiries,
    applications,
    auth,
    careers,
    dashboard,
    editorial,
    inquiries,
    newsletter,
    recruitment,
)
from app.db import get_session
from app.middleware import BodyLimitMiddleware
from app.schemas.errors import ErrorResponse, FieldError
from app.services.auth import AuthError
from app.services.careers import CareerError
from app.services.editorial import EditorialError
from app.services.email_events import EventError
from app.services.newsletter import NewsletterError

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MAX_BODY_BYTES = 32 * 1024

# No CORS middleware: only the Next.js server calls this API, never a browser.
app = FastAPI(title="DOELYS API")
app.include_router(inquiries.router)
app.include_router(auth.router)
app.include_router(admin_inquiries.router)
app.include_router(dashboard.router)
app.include_router(editorial.private)
app.include_router(editorial.public)
app.include_router(newsletter.private)
app.include_router(newsletter.public)
app.include_router(careers.private)
app.include_router(careers.public)
app.include_router(applications.router)
app.include_router(recruitment.router)


class PrivacyAccessFilter(logging.Filter):
    def filter(self, record):
        # Keep access events, but never retain search terms or tokens from the query string.
        if isinstance(record.args, tuple) and len(record.args) > 2:
            args = list(record.args)
            args[2] = str(args[2]).partition("?")[0]
            record.args = tuple(args)
        return True


logging.getLogger("uvicorn.access").addFilter(PrivacyAccessFilter())
configure_access_logging()
app.add_middleware(BodyLimitMiddleware)


@app.middleware("http")
async def limit_body_size(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    try:
        response = await call_next(request)
    except Exception as error:
        # An exception that escapes to the ASGI server may expose payloads in its traceback.
        logger.error("Unexpected request failure: %s", type(error).__name__)
        response = error_response(500, "internal_server_error")
    if request.url.path.startswith(("/v1/admin", "/v1/editorial", "/v1/newsletter", "/v1/careers")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


@app.get("/health", responses={503: {"model": ErrorResponse}})
def health(session: Annotated[Session, Depends(get_session)]) -> dict[str, str]:
    session.execute(select(1))
    return {"status": "ok"}


def error_response(status: int, code: str, fields: list[FieldError] | None = None) -> JSONResponse:
    return JSONResponse(ErrorResponse(code=code, fields=fields or []).model_dump(), status)


@app.exception_handler(RequestValidationError)
def handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [
        FieldError(field=".".join(p for p in e["loc"][1:] if isinstance(p, str)), code=e["type"])
        for e in exc.errors()
    ]
    # Unknown field names are attacker-controlled too: they may hold PII or forged log lines.
    logger.warning("Invalid request: %d validation error(s)", len(fields))
    return error_response(422, "validation_error", fields)


@app.exception_handler(HTTPException)
def handle_http_error(_: Request, exc: HTTPException) -> JSONResponse:
    return error_response(exc.status_code, HTTPStatus(exc.status_code).name.lower())


@app.exception_handler(OperationalError)
def handle_database_unavailable(_: Request, exc: OperationalError) -> JSONResponse:
    logger.error("Database unavailable")
    return error_response(503, "service_unavailable")


@app.exception_handler(Exception)
def handle_unexpected_error(_: Request, __: Exception) -> JSONResponse:
    return error_response(500, "internal_server_error")


@app.exception_handler(EditorialError)
@app.exception_handler(CareerError)
@app.exception_handler(NewsletterError)
@app.exception_handler(EventError)
@app.exception_handler(AuthError)
def handle_domain_error(
    _: Request, error: EditorialError | NewsletterError | EventError | AuthError | CareerError
) -> JSONResponse:
    fields = [FieldError(field=name, code=code) for name, code in getattr(error, "fields", [])]
    code = getattr(error, "code", None) or HTTPStatus(error.status_code).name.lower()
    return error_response(error.status_code, code, fields)
