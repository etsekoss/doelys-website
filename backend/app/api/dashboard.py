from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.auth import CurrentSession, Database
from app.schemas.dashboard import Dashboard
from app.schemas.errors import ErrorResponse
from app.security import require_token
from app.services import dashboard

router = APIRouter(
    prefix="/v1/admin/dashboard",
    tags=["administration dashboard"],
    dependencies=[Depends(require_token)],
    responses={code: {"model": ErrorResponse} for code in (401, 422, 503)},
)


@router.get("")
def read_dashboard(
    session: Database,
    current: CurrentSession,
    days: Annotated[int, Query(description="Period length in days: 7, 30 or 90.")] = 7,
) -> Dashboard:
    """Figures of the modules the session may open; other sections are null or absent."""
    try:
        return dashboard.read_dashboard(session, current, days)
    except dashboard.DashboardError as error:
        raise HTTPException(error.status_code) from error
