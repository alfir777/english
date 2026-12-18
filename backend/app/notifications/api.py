from fastapi import APIRouter, Depends, Query, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.core.i18n import preferred_language
from app.dependencies import get_repo

from .schemas import NotificationActionBody
from .service import NotificationService

router = APIRouter(prefix="/notifications", tags=["notifications"])


def get_notifications_service(repo=Depends(get_repo)) -> NotificationService:
    return NotificationService(repo)


@router.get("")
def list_notifications(
    request: Request,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=50),
    unread_only: bool = False,
    service: NotificationService = Depends(get_notifications_service),
    user: User | None = Depends(current_user),
):
    language = preferred_language(request.headers.get("accept-language"))
    return service.list_for(user, offset, limit, unread_only, language)


@router.get("/unread-count")
def unread_count(
    service: NotificationService = Depends(get_notifications_service),
    user: User | None = Depends(current_user),
):
    return service.unread_count(user)


@router.post("/read-all")
def read_all(
    request: Request, body: NotificationActionBody,
    service: NotificationService = Depends(get_notifications_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    return service.mark_all_read(user)


@router.post("/{notification_id}/read")
def mark_read(
    request: Request, notification_id: int, body: NotificationActionBody,
    service: NotificationService = Depends(get_notifications_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    return {"updated": service.mark_read(user, notification_id)}
