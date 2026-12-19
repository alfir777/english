"""Self-service lesson booking built on the shared teacher schedule."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Protocol

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.rules import require_role
from app.core.time import as_utc, utcnow
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType
from app.teaching.schedule import ScheduleService, local_to_utc, zone


class BookingRepository(Protocol):
    def booking_settings(self, teacher_id: int) -> dict | None: ...
    def save_booking_settings(self, teacher_id: int, fields: dict) -> dict: ...
    def replace_booking_exceptions(
        self, teacher_id: int, exceptions: list[dict]
    ) -> None: ...
    def commit(self) -> None: ...
    def booking_exceptions(
        self, teacher_id: int, date_from: str, date_to: str
    ) -> list[dict]: ...
    def booking_teachers(self, account_id: int) -> list[dict]: ...
    def learner_profile_for_teacher(
        self, account_id: int, teacher_id: int
    ) -> dict | None: ...
    def child_profile_for_teacher(
        self, parent_id: int, child_id: int, teacher_id: int
    ) -> dict | None: ...
    def children(self, parent_id: int) -> list[User]: ...
    def lock_teacher_schedule(self, teacher_id: int) -> None: ...
    def teacher_schedule_events(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime
    ) -> list: ...
    def create_schedule_event(self, fields: dict): ...
    def conflicting_schedule_event(
        self,
        teacher_id: int,
        starts_at: datetime,
        ends_at: datetime,
        exclude_id: int | None = None,
    ) -> bool: ...
    def schedule_event(self, event_id: int): ...
    def update_schedule_event(self, event_id: int, fields: dict): ...
    def student_profiles_for_account(self, account_id: int) -> list: ...
    def create_notification(self, fields: dict) -> None: ...
    def rollback(self) -> None: ...
    def user(self, user_id: int) -> User | None: ...


DEFAULT_SETTINGS = {
    "enabled": False,
    "time_zone": "UTC",
    "weekly_hours": [],
    "duration_minutes": 60,
    "buffer_minutes": 0,
    "min_notice_minutes": 1440,
    "horizon_days": 60,
    "cancel_notice_minutes": 1440,
    "reschedule_notice_minutes": 1440,
}


class BookingService:
    def __init__(self, repo: BookingRepository):
        self.repo = repo

    def settings(self, actor: User | None) -> dict:
        teacher = require_role(actor, "teacher")
        stored = self.repo.booking_settings(teacher.id)
        settings = stored or {
            **DEFAULT_SETTINGS,
            "teacher_id": teacher.id,
        }
        settings["configured"] = stored is not None
        settings["exceptions"] = self.repo.booking_exceptions(
            teacher.id,
            "0001-01-01",
            "9999-12-31",
        )
        return settings

    def save_settings(self, actor: User | None, fields: dict) -> dict:
        teacher = require_role(actor, "teacher")
        try:
            zone(fields["time_zone"])
            weekly = fields["weekly_hours"]
            for interval in weekly:
                start = time.fromisoformat(interval["start"])
                end = time.fromisoformat(interval["end"])
                if interval["weekday"] not in range(7) or start >= end:
                    raise ValueError
            for weekday in range(7):
                daily = sorted(
                    (time.fromisoformat(item["start"]), time.fromisoformat(item["end"]))
                    for item in weekly
                    if item["weekday"] == weekday
                )
                if any(left[1] > right[0] for left, right in zip(daily, daily[1:])):
                    raise ValueError
            exceptions = fields.pop("exceptions", [])
            for exception in exceptions:
                date.fromisoformat(exception["local_date"])
                if bool(exception.get("starts_at")) != bool(exception.get("ends_at")):
                    raise ValueError
                if exception.get("starts_at"):
                    if time.fromisoformat(exception["starts_at"]) >= time.fromisoformat(
                        exception["ends_at"]
                    ):
                        raise ValueError
        except (KeyError, TypeError, ValueError) as error:
            raise InvalidInput("invalid_booking_settings") from error
        self.repo.lock_teacher_schedule(teacher.id)
        saved = self.repo.save_booking_settings(teacher.id, fields)
        self.repo.replace_booking_exceptions(teacher.id, exceptions)
        self.repo.commit()
        saved["exceptions"] = exceptions
        saved["configured"] = True
        return saved

    def exceptions(self, teacher_id: int, start: date, end: date) -> list[dict]:
        return self.repo.booking_exceptions(
            teacher_id, start.isoformat(), end.isoformat()
        )

    def teachers(self, actor: User | None, child_id: int | None = None) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        if actor.role in {"adult", "child"}:
            if child_id is not None:
                raise Forbidden("invalid_booking_learner")
            rows = self.repo.booking_teachers(actor.id)
            available = [
                row
                for row in rows
                if (settings := self.repo.booking_settings(row["teacher_id"]))
                and settings["enabled"]
            ]
            return {
                "teachers": [
                    {key: row[key] for key in ("teacher_id", "teacher_name")}
                    for row in available
                ]
            }
        if actor.role == "parent":
            children = self.repo.children(actor.id)
            if child_id is not None and not any(
                child.id == child_id for child in children
            ):
                raise NotFound("child_not_found")
            rows = []
            for child in children:
                if child_id is not None and child.id != child_id:
                    continue
                for connection in self.repo.booking_teachers(child.id):
                    settings = self.repo.booking_settings(connection["teacher_id"])
                    if settings and settings["enabled"]:
                        rows.append(
                            {
                                "teacher_id": connection["teacher_id"],
                                "teacher_name": connection["teacher_name"],
                                "child_id": child.id,
                                "child_name": child.name,
                            }
                        )
            return {
                "teachers": rows,
                "children": [
                    {"id": child.id, "name": child.name} for child in children
                ],
            }
        raise Forbidden("role_required")

    def _profile(self, actor: User, teacher_id: int, child_id: int | None) -> dict:
        if actor.role in {"adult", "child"}:
            if child_id is not None:
                raise Forbidden("invalid_booking_learner")
            row = self.repo.learner_profile_for_teacher(actor.id, teacher_id)
        elif actor.role == "parent" and child_id is not None:
            row = self.repo.child_profile_for_teacher(actor.id, child_id, teacher_id)
        else:
            raise Forbidden("role_required")
        if row is None:
            raise NotFound("active_teacher_connection_not_found")
        return row

    def availability(
        self,
        actor: User | None,
        teacher_id: int,
        date_from: date,
        date_to: date,
        learner_time_zone: str,
        child_id: int | None = None,
        exclude_event_id: int | None = None,
        *,
        materialize: bool = True,
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        if date_to < date_from or (date_to - date_from).days > 31:
            raise InvalidInput("invalid_booking_range")
        profile = self._profile(actor, teacher_id, child_id)
        settings = self.repo.booking_settings(teacher_id)
        if not settings or not settings["enabled"]:
            return {
                "slots": [],
                "duration_minutes": settings["duration_minutes"] if settings else 60,
                "teacher_name": profile["teacher_name"],
                "time_zone": learner_time_zone,
            }
        learner_tz = zone(learner_time_zone)
        teacher_tz = zone(settings["time_zone"])
        local_from = datetime.combine(date_from, time.min, learner_tz).astimezone(
            timezone.utc
        )
        local_to = datetime.combine(
            date_to + timedelta(days=1), time.min, learner_tz
        ).astimezone(timezone.utc)
        if materialize:
            ScheduleService(self.repo)._materialize(teacher_id, local_from, local_to)
        busy = [
            event
            for event in self.repo.teacher_schedule_events(
                teacher_id, local_from, local_to
            )
            if event.status == "active" and event.id != exclude_event_id
        ]
        teacher_start = local_from.astimezone(teacher_tz).date() - timedelta(days=1)
        teacher_end = local_to.astimezone(teacher_tz).date() + timedelta(days=1)
        exceptions = self.exceptions(teacher_id, teacher_start, teacher_end)
        by_date: dict[str, list[dict]] = {}
        for item in exceptions:
            by_date.setdefault(item["local_date"], []).append(item)
        now = utcnow()
        min_start = now + timedelta(minutes=settings["min_notice_minutes"])
        max_start = now + timedelta(days=settings["horizon_days"])
        slots = []
        cursor = teacher_start
        while cursor <= teacher_end:
            daily = [
                item
                for item in settings["weekly_hours"]
                if item["weekday"] == cursor.weekday()
            ]
            day_exceptions = by_date.get(cursor.isoformat(), [])
            if any(
                not item["available"] and not item["starts_at"]
                for item in day_exceptions
            ):
                daily = []
            for interval in daily:
                window_start = datetime.combine(
                    cursor, time.fromisoformat(interval["start"]), teacher_tz
                )
                window_end = datetime.combine(
                    cursor, time.fromisoformat(interval["end"]), teacher_tz
                )
                candidate = window_start
                duration = timedelta(minutes=settings["duration_minutes"])
                while candidate + duration <= window_end:
                    try:
                        starts_at = local_to_utc(
                            candidate.replace(tzinfo=None).isoformat(),
                            settings["time_zone"],
                        )
                        ends_at = starts_at + duration
                    except InvalidInput:
                        candidate += timedelta(
                            minutes=settings["duration_minutes"]
                            + settings["buffer_minutes"]
                        )
                        continue
                    candidate += timedelta(
                        minutes=settings["duration_minutes"]
                        + settings["buffer_minutes"]
                    )
                    if not (
                        local_from <= starts_at < local_to
                        and min_start <= starts_at <= max_start
                    ):
                        continue
                    blocked = False
                    for exception in day_exceptions:
                        if exception["available"] or not exception["starts_at"]:
                            continue
                        block_start = datetime.combine(
                            cursor,
                            time.fromisoformat(exception["starts_at"]),
                            teacher_tz,
                        ).astimezone(timezone.utc)
                        block_end = datetime.combine(
                            cursor, time.fromisoformat(exception["ends_at"]), teacher_tz
                        ).astimezone(timezone.utc)
                        if starts_at < block_end and ends_at > block_start:
                            blocked = True
                            break
                    if blocked:
                        continue
                    if any(
                        starts_at
                        < as_utc(event.ends_at)
                        + timedelta(minutes=settings["buffer_minutes"])
                        and ends_at + timedelta(minutes=settings["buffer_minutes"])
                        > as_utc(event.starts_at)
                        for event in busy
                    ):
                        continue
                    slots.append(
                        {
                            "starts_at": starts_at.isoformat(),
                            "ends_at": ends_at.isoformat(),
                            "local_start": starts_at.astimezone(learner_tz).isoformat(),
                            "local_date": starts_at.astimezone(learner_tz)
                            .date()
                            .isoformat(),
                        }
                    )
            cursor += timedelta(days=1)
        return {
            "slots": slots,
            "duration_minutes": settings["duration_minutes"],
            "teacher_name": profile["teacher_name"],
            "time_zone": learner_time_zone,
        }

    def _owned_booking(
        self, actor: User, event_id: int, child_id: int | None
    ) -> tuple[dict, object, dict]:
        item = self.repo.schedule_event(event_id)
        if not item or item.kind != "lesson" or item.status != "active":
            raise NotFound("booking_not_found")
        profile = self._profile(actor, item.teacher_id, child_id)
        if item.profile_id != profile["profile_id"]:
            raise NotFound("booking_not_found")
        settings = self.repo.booking_settings(item.teacher_id) or DEFAULT_SETTINGS
        return profile, item, settings

    def cancel(
        self, actor: User | None, event_id: int, child_id: int | None = None
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        profile, item, settings = self._owned_booking(actor, event_id, child_id)
        if as_utc(item.starts_at) <= utcnow() + timedelta(
            minutes=settings["cancel_notice_minutes"]
        ):
            raise Forbidden("booking_cancellation_deadline_passed")
        self.repo.lock_teacher_schedule(item.teacher_id)
        profile, item, settings = self._owned_booking(actor, event_id, child_id)
        if as_utc(item.starts_at) <= utcnow() + timedelta(
            minutes=settings["cancel_notice_minutes"]
        ):
            raise Forbidden("booking_cancellation_deadline_passed")
        self.repo.update_schedule_event(event_id, {"status": "cancelled"})
        notifier = NotificationService(self.repo)
        event_key = f"lesson-cancelled:{event_id}:student"
        learner = (
            actor
            if actor.role != "parent"
            else (self.repo.user(child_id) if child_id else None)
        )
        if learner:
            notifier.best_effort(
                lambda: notifier.notify_user_and_parent(
                    learner,
                    NotificationType.LESSON_CANCELLED,
                    event_key,
                    {"teacher_name": profile["teacher_name"]},
                    "schedule_event",
                    event_id,
                )
            )
        notifier.best_effort(
            lambda: notifier.notify(
                item.teacher_id,
                NotificationType.LESSON_CANCELLED_BY_LEARNER,
                f"lesson-cancelled:{event_id}:teacher",
                {"student_name": profile["student_name"]},
                "schedule_event",
                event_id,
            )
        )
        return {"cancelled": True}

    def reschedule(
        self,
        actor: User | None,
        event_id: int,
        starts_at: str,
        learner_time_zone: str,
        child_id: int | None = None,
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        profile, item, settings = self._owned_booking(actor, event_id, child_id)
        if as_utc(item.starts_at) <= utcnow() + timedelta(
            minutes=settings["reschedule_notice_minutes"]
        ):
            raise Forbidden("booking_reschedule_deadline_passed")
        try:
            start = datetime.fromisoformat(starts_at.replace("Z", "+00:00")).astimezone(
                timezone.utc
            )
        except (ValueError, TypeError) as error:
            raise InvalidInput("invalid_schedule_time") from error
        day = start.astimezone(zone(learner_time_zone)).date()
        # Expand recurring occurrences before taking the final schedule lock. The
        # expansion can commit its batch, so the slot is checked once more under
        # the lock immediately before the update.
        self.availability(
            actor,
            item.teacher_id,
            day,
            day,
            learner_time_zone,
            child_id,
            exclude_event_id=event_id,
        )
        self.repo.lock_teacher_schedule(item.teacher_id)
        profile, item, settings = self._owned_booking(actor, event_id, child_id)
        if as_utc(item.starts_at) <= utcnow() + timedelta(
            minutes=settings["reschedule_notice_minutes"]
        ):
            raise Forbidden("booking_reschedule_deadline_passed")
        availability = self.availability(
            actor,
            item.teacher_id,
            day,
            day,
            learner_time_zone,
            child_id,
            exclude_event_id=event_id,
            materialize=False,
        )
        slot = next(
            (
                value
                for value in availability["slots"]
                if as_utc(datetime.fromisoformat(value["starts_at"])) == start
            ),
            None,
        )
        if slot is None:
            raise InvalidInput("booking_slot_unavailable")
        end = datetime.fromisoformat(slot["ends_at"])
        buffer = settings["buffer_minutes"]
        if self.repo.conflicting_schedule_event(
            item.teacher_id,
            start - timedelta(minutes=buffer),
            end + timedelta(minutes=buffer),
            event_id,
        ):
            raise InvalidInput("booking_slot_unavailable")
        updated = self.repo.update_schedule_event(
            event_id,
            {
                "starts_at": start,
                "ends_at": end,
                "time_zone": settings["time_zone"],
            },
        )
        notifier = NotificationService(self.repo)
        date_label = start.astimezone(zone(learner_time_zone)).strftime(
            "%Y-%m-%d %H:%M"
        )
        notifier.best_effort(
            lambda: notifier.notify(
                item.teacher_id,
                NotificationType.LESSON_RESCHEDULED_BY_LEARNER,
                f"lesson-rescheduled:{event_id}:{start.isoformat()}:teacher",
                {"student_name": profile["student_name"], "date_label": date_label},
                "schedule_event",
                event_id,
            )
        )
        learner = (
            actor
            if actor.role != "parent"
            else (self.repo.user(child_id) if child_id else None)
        )
        if learner:
            notifier.best_effort(
                lambda: notifier.notify_user_and_parent(
                    learner,
                    NotificationType.LESSON_RESCHEDULED,
                    f"lesson-rescheduled:{event_id}:{start.isoformat()}:student",
                    {"teacher_name": profile["teacher_name"], "date_label": date_label},
                    "schedule_event",
                    event_id,
                )
            )
        return {
            "event": {
                "id": updated.id,
                "starts_at": as_utc(updated.starts_at).isoformat(),
                "ends_at": as_utc(updated.ends_at).isoformat(),
                "teacher_name": profile["teacher_name"],
            }
        }

    def book(
        self,
        actor: User | None,
        teacher_id: int,
        starts_at: str,
        learner_time_zone: str,
        child_id: int | None = None,
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        profile = self._profile(actor, teacher_id, child_id)
        try:
            start = datetime.fromisoformat(starts_at.replace("Z", "+00:00")).astimezone(
                timezone.utc
            )
        except (ValueError, TypeError) as error:
            raise InvalidInput("invalid_schedule_time") from error
        settings = self.repo.booking_settings(teacher_id)
        if not settings or not settings["enabled"]:
            raise Forbidden("booking_disabled")
        local_date = start.astimezone(zone(learner_time_zone)).date()
        available = self.availability(
            actor, teacher_id, local_date, local_date, learner_time_zone, child_id
        )
        slot = next(
            (
                item
                for item in available["slots"]
                if as_utc(datetime.fromisoformat(item["starts_at"])) == start
            ),
            None,
        )
        if slot is None:
            raise InvalidInput("booking_slot_unavailable")
        end = datetime.fromisoformat(slot["ends_at"])
        # Recurrence expansion may commit its batch, so serialize and recompute
        # availability after expansion and keep that lock through the insert.
        self.repo.lock_teacher_schedule(teacher_id)
        settings = self.repo.booking_settings(teacher_id)
        if not settings or not settings["enabled"]:
            raise Forbidden("booking_disabled")
        profile = self._profile(actor, teacher_id, child_id)
        available = self.availability(
            actor,
            teacher_id,
            local_date,
            local_date,
            learner_time_zone,
            child_id,
            materialize=False,
        )
        slot = next(
            (
                item
                for item in available["slots"]
                if as_utc(datetime.fromisoformat(item["starts_at"])) == start
            ),
            None,
        )
        if slot is None:
            raise InvalidInput("booking_slot_unavailable")
        end = datetime.fromisoformat(slot["ends_at"])
        if self.repo.conflicting_schedule_event(
            teacher_id,
            start - timedelta(minutes=settings["buffer_minutes"]),
            end + timedelta(minutes=settings["buffer_minutes"]),
        ):
            raise InvalidInput("booking_slot_unavailable")
        event = self.repo.create_schedule_event(
            {
                "teacher_id": teacher_id,
                "profile_id": profile["profile_id"],
                "kind": "lesson",
                "status": "active",
                "title": "lesson",
                "notes": "",
                "starts_at": start,
                "ends_at": end,
                "time_zone": settings["time_zone"],
            }
        )
        # Persist notifications after the lesson commit; failures are contained by the service.
        notifier = NotificationService(self.repo)
        date_label = start.astimezone(zone(learner_time_zone)).strftime(
            "%Y-%m-%d %H:%M"
        )
        notifier.best_effort(
            lambda: notifier.notify(
                teacher_id,
                NotificationType.LESSON_BOOKED,
                f"lesson-booked:{event.id}:teacher",
                {"student_name": profile["student_name"], "date_label": date_label},
                "schedule_event",
                event.id,
            )
        )
        student_id = profile.get("account_id")
        if student_id:
            learner = self.repo.user(student_id)
            if learner:
                notifier.best_effort(
                    lambda: notifier.notify_user_and_parent(
                        learner,
                        NotificationType.LESSON_BOOKING_CONFIRMED,
                        f"lesson-booked:{event.id}:student",
                        {
                            "teacher_name": profile["teacher_name"],
                            "date_label": date_label,
                        },
                        "schedule_event",
                        event.id,
                    )
                )
        return {
            "event": {
                "id": event.id,
                "starts_at": as_utc(event.starts_at).isoformat(),
                "ends_at": as_utc(event.ends_at).isoformat(),
                "teacher_name": profile["teacher_name"],
            }
        }
