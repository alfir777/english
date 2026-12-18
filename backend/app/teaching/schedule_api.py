"""Versioned teacher calendar and learner appointment endpoints."""

from datetime import date

from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.core.schemas import CsrfBody
from app.dependencies import get_repo
from app.http import localized_response
from app.teaching.schedule import ScheduleRepository, ScheduleService
from app.teaching.schedule_schemas import MoveScheduleEventBody, ScheduleEventBody

teacher_router = APIRouter(prefix="/teacher/schedule")
learner_router = APIRouter(prefix="/schedule")


def get_schedule(repo: ScheduleRepository = Depends(get_repo)) -> ScheduleService:
    return ScheduleService(repo)


@teacher_router.get("")
def teacher_calendar(
    date_from: date, date_to: date, time_zone: str,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    return {"events": service.teacher_calendar(user, date_from, date_to, time_zone)}


@teacher_router.get("/upcoming")
def teacher_upcoming(
    limit: int = 5,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    return {"events": service.teacher_upcoming(user, limit)}


@teacher_router.post("")
def create_event(
    request: Request, body: ScheduleEventBody,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    event = service.create(
        user, kind=body.kind, profile_id=body.profile_id,
        title=body.title, notes=body.notes, local_start=body.local_start,
        duration_minutes=body.duration_minutes, time_zone=body.time_zone,
        recurrence=body.recurrence.model_dump() if body.recurrence else None,
    )
    return localized_response(request, "changes_saved", {"event": event})


@teacher_router.patch("/{event_id}")
def move_event(
    request: Request, event_id: int, body: MoveScheduleEventBody,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    event = service.move(
        user, event_id, local_start=body.local_start,
        duration_minutes=body.duration_minutes, time_zone=body.time_zone,
        title=body.title, notes=body.notes,
    )
    return localized_response(request, "changes_saved", {"event": event})


@teacher_router.post("/{event_id}/cancel")
def cancel_event(
    request: Request, event_id: int, body: CsrfBody,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.cancel(user, event_id)
    return localized_response(request, "changes_saved")


@learner_router.get("")
def learner_calendar(
    date_from: date, date_to: date, time_zone: str,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    return {"events": service.learner_calendar(user, date_from, date_to, time_zone)}


@learner_router.get("/upcoming")
def learner_upcoming(
    limit: int = 5,
    service: ScheduleService = Depends(get_schedule),
    user: User | None = Depends(current_user),
):
    return {"events": service.learner_upcoming(user, limit)}
