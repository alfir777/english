"""ASGI composition root for the versioned API and built frontend."""

import logging
import secrets
from pathlib import Path

import sentry_sdk
from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sentry_sdk.integrations.logging import LoggingIntegration
from starlette.middleware.sessions import SessionMiddleware

from app.admin import api as admin_api
from app.auth import api as auth_api
from app.core.config import get_settings
from app.core.errors import (
    ApplicationError,
    Forbidden,
    NotFound,
    ScheduleConflict,
    Unauthenticated,
    Unavailable,
)
from app.core.i18n import message_for, preferred_language
from app.dependencies import get_repo
from app.families import api as families_api
from app.http import localized_error
from app.learning import api as learning_api
from app.notifications.api import router as notifications_router
from app.reports import api as reports_api
from app.repositories import SqlAlchemyRepository
from app.teaching.api import account_router as teaching_account_router
from app.teaching.api import connections_router as teaching_connections_router
from app.teaching.api import invitations_router as teaching_invitations_router
from app.teaching.api import router as teaching_router
from app.teaching.schedule_api import booking_router as booking_schedule_router
from app.teaching.schedule_api import learner_router as learner_schedule_router
from app.teaching.schedule_api import teacher_router as teacher_schedule_router

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "frontend" / "dist"
settings = get_settings()
if settings.sentry_dsn:
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.app_env,
        auto_session_tracking=False,
        data_collection={"user_info": False, "http_bodies": []},
        integrations=[
            LoggingIntegration(
                level=logging.INFO,
                event_level=None,
                breadcrumb_level=logging.INFO,
            )
        ],
        max_request_body_size="never",
        traces_sample_rate=settings.traces_sample_rate,
    )


app = FastAPI(
    title="English JaTu API",
    docs_url=None if settings.production else "/docs",
)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.session_secret or secrets.token_urlsafe(48),
    same_site="lax",
    https_only=settings.production,
    session_cookie="english_session",
    max_age=60 * 60 * 24 * 14,
)


@app.exception_handler(ApplicationError)
def application_error_handler(request: Request, error: ApplicationError):
    status = 400
    if isinstance(error, Unauthenticated):
        status = 401
    elif isinstance(error, Forbidden):
        status = 403
    elif isinstance(error, NotFound):
        status = 404
    elif isinstance(error, Unavailable):
        status = 503
    if isinstance(error, ScheduleConflict):
        language = preferred_language(request.headers.get("accept-language"))
        ranges = "; ".join(
            f'{item.get("requested_start", item.get("starts_at"))}–'
            f'{item.get("requested_end", item.get("ends_at"))}'
            for item in error.conflicts[:8]
        )
        return JSONResponse(
            {
                "detail": f'{message_for("schedule_conflict", language)}: {ranges}' if ranges else message_for("schedule_conflict", language),
                "conflicts": error.conflicts,
            },
            status_code=status,
            headers={"Content-Language": language, "Vary": "Accept-Language"},
        )
    return localized_error(request, str(error), status)


@app.exception_handler(RequestValidationError)
def validation_error_handler(request: Request, _: RequestValidationError):
    return localized_error(request, "invalid_form", 422)


@app.exception_handler(Exception)
async def internal_error_handler(request: Request, _: Exception):
    return localized_error(request, "internal_error", 500)


v1 = APIRouter(prefix="/api/v1")
v1.include_router(auth_api.router)
v1.include_router(admin_api.router)
v1.include_router(families_api.router)
v1.include_router(learning_api.router)
v1.include_router(notifications_router)
v1.include_router(teaching_router)
v1.include_router(teaching_invitations_router)
v1.include_router(teaching_connections_router)
v1.include_router(teaching_account_router)
v1.include_router(teacher_schedule_router)
v1.include_router(learner_schedule_router)
v1.include_router(booking_schedule_router)
v1.include_router(reports_api.router)


@v1.get("/health")
def health(repo: SqlAlchemyRepository = Depends(get_repo)):
    repo.health()
    return {"status": "ok"}


app.include_router(v1)

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(DIST / "assets")), name="assets")


@app.get("/favicon.svg", include_in_schema=False)
def favicon(request: Request):
    path = DIST / "favicon.svg"
    return (
        FileResponse(path)
        if path.exists()
        else localized_error(request, "not_found", 404)
    )


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str, request: Request):
    if path.startswith("api/"):
        return localized_error(request, "not_found", 404)
    index = DIST / "index.html"
    if not index.exists():
        return localized_error(request, "frontend_build_missing", 503)
    return FileResponse(index)
