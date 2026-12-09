from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import AdminAuditEvent
from app.schemas.auth import AuditEvent, LoginRequest, LoginResponse, SessionInfo
from app.schemas.errors import ErrorResponse
from app.security import hash_client, require_token
from app.services import auth

router = APIRouter(
    prefix="/v1/admin",
    tags=["administration"],
    dependencies=[Depends(require_token)],
    responses={code: {"model": ErrorResponse} for code in (401, 403, 422, 429, 503)},
)
Database = Annotated[Session, Depends(get_session)]


def current_session(
    request: Request,
    session: Database,
    x_admin_session: Annotated[str, Header()] = "",
    x_csrf_token: Annotated[str, Header()] = "",
) -> auth.AuthContext:
    csrf = x_csrf_token if request.method not in {"GET", "HEAD"} else None
    try:
        return auth.authenticate(session, x_admin_session, csrf)
    except auth.AuthError as error:
        raise HTTPException(error.status_code) from error


CurrentSession = Annotated[auth.AuthContext, Depends(current_session)]


@router.post("/login", response_model=LoginResponse)
def login(
    data: LoginRequest,
    session: Database,
    network: Annotated[str, Depends(hash_client)],
    x_admin_session: Annotated[str, Header()] = "",
) -> LoginResponse:
    try:
        return auth.login(session, data, network, x_admin_session)
    except auth.AuthError as error:
        raise HTTPException(error.status_code) from error


@router.get("/session")
def read_session(current: CurrentSession) -> SessionInfo:
    return current.info


@router.post("/logout", status_code=204)
def logout(session: Database, current: CurrentSession) -> Response:
    auth.logout(session, current)
    return Response(status_code=204)


@router.post("/logout-all", status_code=204)
def logout_all(session: Database, current: CurrentSession) -> Response:
    auth.logout(session, current, all_sessions=True)
    return Response(status_code=204)


@router.get("/audit")
def read_audit(
    session: Database,
    current: CurrentSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
) -> list[AuditEvent]:
    try:
        auth.require_permission(current, "audit")
    except auth.AuthError as error:
        raise HTTPException(error.status_code) from error
    events = session.scalars(
        select(AdminAuditEvent)
        .order_by(AdminAuditEvent.created_at.desc(), AdminAuditEvent.id.desc())
        .limit(limit)
    )
    return [AuditEvent.model_validate(event) for event in events]
