"""Calendar rules shared by teachers and their connected students."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Protocol
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.rules import require_role
from app.core.time import as_utc, utcnow
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType
from app.teaching.entities import ScheduleEvent, StudentProfile
from app.teaching.recurrence import build_rrule, occurrence_starts, recurrence_key


class ScheduleRepository(Protocol):
    def user(self, user_id: int) -> User | None: ...
    def active_link(self, teacher_id: int, learner_id: int) -> bool: ...
    def student_profile(self, profile_id: int) -> StudentProfile | None: ...
    def student_profiles_for_account(self, account_id: int) -> list[StudentProfile]: ...
    def lock_teacher_schedule(self, teacher_id: int) -> None: ...
    def conflicting_schedule_event(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> bool: ...
    def schedule_conflicts(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> list[dict]: ...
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
    def upcoming_child_lessons(
        self, parent_id: int, child_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]: ...
    def parent_owns_child(self, parent_id: int, child_id: int) -> bool: ...
    def create_schedule_event(self, fields: dict) -> ScheduleEvent: ...
    def update_schedule_event(self, event_id: int, fields: dict) -> ScheduleEvent: ...
    def active_recurring_series(self, teacher_id: int) -> list[dict]: ...
    def create_recurring_series(self, fields: dict, occurrences: list[dict]) -> ScheduleEvent: ...
    def materialize_recurring_occurrences(self, series_id: int, occurrences: list[dict]) -> None: ...
    def save_recurring_exception(self, series_id: int, key: str, action: str, starts_at: datetime | None = None, ends_at: datetime | None = None) -> None: ...
    def update_occurrence_with_exception(self, event_id: int, fields: dict, series_id: int, key: str, action: str, starts_at: datetime | None = None, ends_at: datetime | None = None) -> ScheduleEvent: ...
    def cancel_occurrence_with_exception(self, event_id: int, series_id: int, key: str) -> None: ...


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


def recurring_local_to_utc(value: datetime, time_zone: str) -> datetime | None:
    """Map RFC recurrence wall time; omit DST gaps and choose the first fold."""
    tz = zone(time_zone)
    choices = {
        candidate.astimezone(timezone.utc)
        for fold in (0, 1)
        if (
            candidate := value.replace(tzinfo=tz, fold=fold)
        ).astimezone(timezone.utc).astimezone(tz).replace(tzinfo=None) == value
    }
    return min(choices) if choices else None


def event_data(item: ScheduleEvent, *, learner: bool = False) -> dict:
    start = as_utc(item.starts_at).astimezone(timezone.utc)
    end = as_utc(item.ends_at).astimezone(timezone.utc)
    result = {
        "id": item.id, "kind": item.kind, "status": item.status,
        "title": item.title, "starts_at": start.isoformat(),
        "ends_at": end.isoformat(), "time_zone": item.time_zone,
        "duration_minutes": int((end - start).total_seconds() // 60),
        "is_recurring": item.recurrence_series_id is not None,
    }
    if learner:
        result.update({"teacher_name": item.teacher_name, "teacher_id": item.teacher_id})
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
        self._materialize(teacher.id, start, end)
        return [
            event_data(item)
            for item in self.repo.teacher_schedule_events(teacher.id, start, end)
        ]

    def teacher_upcoming(self, actor: User | None, limit: int = 5) -> list[dict]:
        teacher = require_role(actor, "teacher")
        if not 1 <= limit <= 20:
            raise InvalidInput("invalid_schedule_range")
        now = utcnow()
        self._materialize(teacher.id, now, now + timedelta(days=180))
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
        self._materialize(actor.id, start, end)
        return [
            event_data(item, learner=True)
            for item in self.repo.learner_schedule_events(actor.id, start, end)
        ]

    def learner_upcoming(
        self, actor: User | None, limit: int = 5, child_id: int | None = None,
    ) -> list[dict]:
        if actor is None:
            raise Unauthenticated("login_required")
        if not 1 <= limit <= 20:
            raise InvalidInput("invalid_schedule_range")
        if actor.role == "parent":
            if child_id is None:
                return []
            if not self.repo.parent_owns_child(actor.id, child_id):
                raise NotFound("child_not_found")
            now = utcnow()
            self._materialize_for_learner(child_id, now, now + timedelta(days=180))
            return [
                event_data(item, learner=True)
                for item in self.repo.upcoming_child_lessons(
                    actor.id, child_id, now, limit,
                )
            ]
        if actor.role not in {"adult", "child"}:
            raise Forbidden("role_required")
        now = utcnow()
        # Series belong to a tutor; only series tied to this learner profile are expanded.
        self._materialize_for_learner(actor.id, now, now + timedelta(days=180))
        return [
            event_data(item, learner=True)
            for item in self.repo.upcoming_learner_lessons(actor.id, utcnow(), limit)
        ]

    def create(
        self, actor: User | None, *, kind: str, profile_id: int | None,
        title: str, notes: str, local_start: str, duration_minutes: int,
        time_zone: str, recurrence: dict | None = None,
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
        self._materialize(teacher.id, start, end + timedelta(days=365))
        # Materialization can commit its own batch; reacquire serialization lock before checking.
        self.repo.lock_teacher_schedule(teacher.id)
        if recurrence and kind == "lesson":
            result = self._create_recurring(
                teacher.id, profile_id, title, notes, local_start, duration_minutes,
                time_zone, recurrence,
            )
            self._notify_profile(profile, teacher, result["id"], NotificationType.LESSON_SCHEDULED, local_start)
            return result
        if self.repo.conflicting_schedule_event(teacher.id, start, end):
            raise InvalidInput("schedule_conflict")
        item = self.repo.create_schedule_event({
            "teacher_id": teacher.id, "profile_id": profile_id,
            "kind": kind, "status": "active", "title": title, "notes": notes,
            "starts_at": start, "ends_at": end, "time_zone": time_zone,
        })
        if kind == "lesson":
            self._notify_profile(profile, teacher, item.id, NotificationType.LESSON_SCHEDULED, local_start)
        return event_data(item)

    def _notify_profile(
        self, profile: StudentProfile | None, teacher: User, event_id: int,
        event_type: NotificationType, local_start: str,
    ) -> None:
        service = NotificationService(self.repo)

        def send() -> None:
            if (
                not profile or not profile.account_id
                or not self.repo.active_link(profile.tutor_id, profile.account_id)
            ):
                return
            learner = self.repo.user(profile.account_id)
            if learner:
                service.notify_user_and_parent(
                learner, event_type,
                f"schedule:{event_id}:{event_type.value}:{local_start}",
                    {
                        "teacher_name": teacher.name,
                        "student_name": profile.name,
                        "date_label": local_start.replace("T", " "),
                    }, "schedule_event", event_id,
                )

        service.best_effort(send)

    def _create_recurring(
        self, teacher_id: int, profile_id: int | None, title: str, notes: str,
        local_start: str, duration_minutes: int, time_zone: str, recurrence: dict,
    ) -> dict:
        try:
            start_local = datetime.fromisoformat(local_start)
            frequency = str(recurrence["frequency"]).upper()
            interval = int(recurrence.get("interval", 1))
            weekdays = list(recurrence.get("weekdays") or [])
            end_type = recurrence.get("end_type", "never")
            end_date = date.fromisoformat(recurrence["end_date"]) if recurrence.get("end_date") else None
            count = int(recurrence["count"]) if recurrence.get("count") else None
        except (KeyError, TypeError, ValueError) as error:
            raise InvalidInput("invalid_recurrence") from error
        if frequency not in {"DAILY", "WEEKLY", "MONTHLY"} or interval not in {1, 2}:
            raise InvalidInput("invalid_recurrence")
        if frequency != "WEEKLY" and interval != 1:
            raise InvalidInput("invalid_recurrence")
        if frequency == "WEEKLY" and (
            not weekdays or len(set(weekdays)) != len(weekdays)
            or not set(weekdays) <= {"MO", "TU", "WE", "TH", "FR", "SA", "SU"}
        ):
            raise InvalidInput("invalid_recurrence")
        if end_type not in {"never", "date", "count"}:
            raise InvalidInput("invalid_recurrence")
        if (end_type == "date") != (end_date is not None) or (end_type == "count") != (count is not None):
            raise InvalidInput("invalid_recurrence")
        if end_date and (end_date < start_local.date() or end_date > start_local.date() + timedelta(days=3660)):
            raise InvalidInput("invalid_recurrence")
        if count and not 2 <= count <= 500:
            raise InvalidInput("invalid_recurrence")
        rule = build_rrule(frequency, interval, weekdays, end_date, count)
        local_limit = min(start_local + timedelta(days=365), datetime.combine(end_date + timedelta(days=1), time.min) if end_date else start_local + timedelta(days=365))
        starts = occurrence_starts(start_local, rule, start_local, local_limit)
        if count is not None:
            starts = starts[:count]
        if not starts:
            raise InvalidInput("invalid_recurrence")
        occurrences = []
        for local in starts:
            utc_start = recurring_local_to_utc(local, time_zone)
            if utc_start is None:
                # RFC 5545 omits nonexistent local times (for example, a DST gap).
                continue
            occurrences.append({
                "teacher_id": teacher_id, "profile_id": profile_id,
                "kind": "lesson", "status": "active", "title": title,
                "notes": notes, "starts_at": utc_start,
                "ends_at": utc_start + timedelta(minutes=duration_minutes),
                "time_zone": time_zone,
                "recurrence_key": recurrence_key(local),
            })
        if not occurrences:
            raise InvalidInput("invalid_recurrence")
        fields = {
            "teacher_id": teacher_id, "profile_id": profile_id,
            "title": title, "notes": notes, "time_zone": time_zone,
            "local_start": start_local, "duration_minutes": duration_minutes,
            "rrule": rule, "interval": interval,
            "ends_at": datetime.combine(end_date, time.max) if end_date else None,
            "count": count, "active": True,
            "materialized_through": max(row["starts_at"] for row in occurrences),
        }
        return event_data(self.repo.create_recurring_series(fields, occurrences))

    def _materialize(self, teacher_id: int, start: datetime, end: datetime) -> None:
        series_reader = getattr(self.repo, "active_recurring_series", None)
        if series_reader is None:
            return
        if (end - start).days > 366:
            raise InvalidInput("invalid_schedule_range")
        for series in series_reader(teacher_id):
            tz = zone(series["time_zone"])
            local_from = start.astimezone(tz).replace(tzinfo=None)
            local_to = end.astimezone(tz).replace(tzinfo=None)
            starts = occurrence_starts(series["local_start"], series["rrule"], local_from, local_to)
            values = []
            for local in starts:
                instant = recurring_local_to_utc(local, series["time_zone"])
                if instant is None:
                    continue
                values.append({
                    "teacher_id": teacher_id, "profile_id": series["profile_id"],
                    "kind": "lesson", "status": "active", "title": series["title"],
                    "notes": series["notes"], "starts_at": instant,
                    "ends_at": instant + timedelta(minutes=series["duration_minutes"]),
                    "time_zone": series["time_zone"], "recurrence_key": recurrence_key(local),
                })
            self.repo.materialize_recurring_occurrences(series["id"], values)

    def _materialize_for_learner(self, account_id: int, start: datetime, end: datetime) -> None:
        for profile in self.repo.student_profiles_for_account(account_id):
            self._materialize(profile.tutor_id, start, end)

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
        fields = {
            "starts_at": start, "ends_at": end, "time_zone": time_zone,
            "title": title, "notes": notes,
        }
        if item.recurrence_series_id and item.recurrence_key:
            updated = self.repo.update_occurrence_with_exception(
                event_id, fields, item.recurrence_series_id, item.recurrence_key,
                "moved", start, end,
            )
        else:
            updated = self.repo.update_schedule_event(event_id, fields)
        if item.kind == "lesson" and item.profile_id:
            NotificationService(self.repo).best_effort(lambda: self._notify_profile(
                self.repo.student_profile(item.profile_id), teacher, event_id,
                NotificationType.LESSON_RESCHEDULED, local_start,
            ))
        return event_data(updated)

    def cancel(self, actor: User | None, event_id: int) -> None:
        teacher = require_role(actor, "teacher")
        self.repo.lock_teacher_schedule(teacher.id)
        item = self._owned_event(teacher.id, event_id)
        if item.status == "active":
            if item.recurrence_series_id and item.recurrence_key:
                self.repo.cancel_occurrence_with_exception(
                    event_id, item.recurrence_series_id, item.recurrence_key,
                )
            else:
                self.repo.update_schedule_event(event_id, {"status": "cancelled"})
            if item.kind == "lesson" and item.profile_id:
                def notify_cancelled() -> None:
                    profile = self.repo.student_profile(item.profile_id)
                    if profile and profile.account_id:
                        learner = self.repo.user(profile.account_id)
                        if learner:
                            NotificationService(self.repo).notify_user_and_parent(
                                learner, NotificationType.LESSON_CANCELLED,
                                f"schedule:{event_id}:cancelled",
                                {"teacher_name": teacher.name, "student_name": profile.name},
                                "schedule_event", event_id,
                            )

                NotificationService(self.repo).best_effort(notify_cancelled)
