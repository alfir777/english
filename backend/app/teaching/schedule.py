"""Calendar rules shared by teachers and their connected students."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Protocol
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.rules import require_role
from app.core.time import as_utc, utcnow
from app.teaching.entities import ScheduleEvent, StudentProfile


class ScheduleRepository(Protocol):
    def student_profile(self, profile_id: int) -> StudentProfile | None: ...
    def lock_teacher_schedule(self, teacher_id: int) -> None: ...
    def conflicting_schedule_event(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> bool: ...
    def schedule_event(self, event_id: int) -> ScheduleEvent | None: ...
    def teacher_schedule_events(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
    ) -> list[ScheduleEvent]: ...
    def upcoming_teacher_lessons(
        self, teacher_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]: ...
    def learner_schedule_events(
        self, account_id: int, starts_at: datetime, ends_at: datetime,
    ) -> list[ScheduleEvent]: ...
    def upcoming_learner_lessons(
        self, account_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]: ...
    def create_schedule_event(self, fields: dict) -> ScheduleEvent: ...
    def update_schedule_event(self, event_id: int, fields: dict) -> ScheduleEvent: ...


def zone(name: str) -> ZoneInfo:
    if not name or len(name) > 64:
        raise InvalidInput("invalid_time_zone")
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise InvalidInput("invalid_time_zone") from error


def local_to_utc(value: str, time_zone: str) -> datetime:
    try:
        local = datetime.fromisoformat(value)
    except ValueError as error:
        raise InvalidInput("invalid_schedule_time") from error
    if local.tzinfo is not None:
        raise InvalidInput("invalid_schedule_time")
    tz = zone(time_zone)
    choices = {
        candidate.astimezone(timezone.utc)
        for fold in (0, 1)
        if (
            candidate := local.replace(tzinfo=tz, fold=fold)
        ).astimezone(timezone.utc).astimezone(tz).replace(tzinfo=None) == local
    }
    if len(choices) != 1:
        # Gaps and ambiguous local times need an explicit different time.
        raise InvalidInput("invalid_schedule_time")
    return choices.pop()


def event_data(item: ScheduleEvent, *, learner: bool = False) -> dict:
    start = as_utc(item.starts_at).astimezone(timezone.utc)
    end = as_utc(item.ends_at).astimezone(timezone.utc)
    result = {
        "id": item.id, "kind": item.kind, "status": item.status,
        "title": item.title, "starts_at": start.isoformat(),
        "ends_at": end.isoformat(), "time_zone": item.time_zone,
        "duration_minutes": int((end - start).total_seconds() // 60),
    }
    if learner:
        result["teacher_name"] = item.teacher_name
    else:
        result.update({
            "profile_id": item.profile_id, "student_name": item.student_name,
            "notes": item.notes,
        })
    return result


class ScheduleService:
    def __init__(self, repo: ScheduleRepository):
        self.repo = repo

    def _range(
        self, date_from: date, date_to: date, time_zone: str
    ) -> tuple[datetime, datetime]:
        if date_to <= date_from or (date_to - date_from).days > 45:
            raise InvalidInput("invalid_schedule_range")
        tz = zone(time_zone)
        start = datetime.combine(date_from, time.min, tzinfo=tz).astimezone(timezone.utc)
        end = datetime.combine(date_to, time.min, tzinfo=tz).astimezone(timezone.utc)
        return start, end

    def _owned_event(self, teacher_id: int, event_id: int) -> ScheduleEvent:
        item = self.repo.schedule_event(event_id)
        if not item or item.teacher_id != teacher_id:
            raise NotFound("schedule_event_not_found")
        return item

    def teacher_calendar(
        self, actor: User | None, date_from: date, date_to: date, time_zone: str
    ) -> list[dict]:
        teacher = require_role(actor, "teacher")
        start, end = self._range(date_from, date_to, time_zone)
        return [
            event_data(item)
            for item in self.repo.teacher_schedule_events(teacher.id, start, end)
        ]

    def teacher_upcoming(self, actor: User | None, limit: int = 5) -> list[dict]:
        teacher = require_role(actor, "teacher")
        if not 1 <= limit <= 20:
            raise InvalidInput("invalid_schedule_range")
        return [
            event_data(item)
            for item in self.repo.upcoming_teacher_lessons(teacher.id, utcnow(), limit)
        ]

    def learner_calendar(
        self, actor: User | None, date_from: date, date_to: date, time_zone: str
    ) -> list[dict]:
        if actor is None:
            raise Unauthenticated("login_required")
        if actor.role not in {"adult", "child"}:
            raise Forbidden("role_required")
        start, end = self._range(date_from, date_to, time_zone)
        return [
            event_data(item, learner=True)
            for item in self.repo.learner_schedule_events(actor.id, start, end)
        ]

    def learner_upcoming(self, actor: User | None, limit: int = 5) -> list[dict]:
        if actor is None:
            raise Unauthenticated("login_required")
        if actor.role not in {"adult", "child"}:
            raise Forbidden("role_required")
        if not 1 <= limit <= 20:
            raise InvalidInput("invalid_schedule_range")
        return [
            event_data(item, learner=True)
            for item in self.repo.upcoming_learner_lessons(actor.id, utcnow(), limit)
        ]

    def create(
        self, actor: User | None, *, kind: str, profile_id: int | None,
        title: str, notes: str, local_start: str, duration_minutes: int,
        time_zone: str,
    ) -> dict:
        teacher = require_role(actor, "teacher")
        if kind not in {"lesson", "blocked"}:
            raise InvalidInput("invalid_schedule_event")
        if kind == "lesson":
            profile = self.repo.student_profile(profile_id) if profile_id else None
            if not profile or profile.tutor_id != teacher.id:
                raise NotFound("student_profile_not_found")
            if profile.archived:
                raise Forbidden("student_profile_archived")
        elif profile_id is not None:
            raise InvalidInput("invalid_schedule_event")
        title, notes = title.strip(), notes.strip()
        if not 1 <= len(title) <= 120 or len(notes) > 2000:
            raise InvalidInput("invalid_schedule_event")
        if not 15 <= duration_minutes <= 480:
            raise InvalidInput("invalid_schedule_duration")
        start = local_to_utc(local_start, time_zone)
        end = start + timedelta(minutes=duration_minutes)
        self.repo.lock_teacher_schedule(teacher.id)
        if self.repo.conflicting_schedule_event(teacher.id, start, end):
            raise InvalidInput("schedule_conflict")
        item = self.repo.create_schedule_event({
            "teacher_id": teacher.id, "profile_id": profile_id,
            "kind": kind, "status": "active", "title": title, "notes": notes,
            "starts_at": start, "ends_at": end, "time_zone": time_zone,
        })
        return event_data(item)

    def move(
        self, actor: User | None, event_id: int, *, local_start: str,
        duration_minutes: int, time_zone: str, title: str, notes: str,
    ) -> dict:
        teacher = require_role(actor, "teacher")
        if not 15 <= duration_minutes <= 480:
            raise InvalidInput("invalid_schedule_duration")
        title, notes = title.strip(), notes.strip()
        if not 1 <= len(title) <= 120 or len(notes) > 2000:
            raise InvalidInput("invalid_schedule_event")
        start = local_to_utc(local_start, time_zone)
        end = start + timedelta(minutes=duration_minutes)
        self.repo.lock_teacher_schedule(teacher.id)
        item = self._owned_event(teacher.id, event_id)
        if item.status != "active":
            raise InvalidInput("schedule_event_cancelled")
        if self.repo.conflicting_schedule_event(teacher.id, start, end, event_id):
            raise InvalidInput("schedule_conflict")
        updated = self.repo.update_schedule_event(event_id, {
            "starts_at": start, "ends_at": end, "time_zone": time_zone,
            "title": title, "notes": notes,
        })
        return event_data(updated)

    def cancel(self, actor: User | None, event_id: int) -> None:
        teacher = require_role(actor, "teacher")
        self.repo.lock_teacher_schedule(teacher.id)
        item = self._owned_event(teacher.id, event_id)
        if item.status == "active":
            self.repo.update_schedule_event(event_id, {"status": "cancelled"})
