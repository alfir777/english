"""Persistence for teacher calendars and student-visible lessons."""

from datetime import datetime

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from app.auth.models import UserModel
from app.core.errors import InvalidInput, ScheduleConflict
from app.teaching.entities import ScheduleEvent, StudentProfile
from app.teaching.models import (
    RecurringLessonExceptionModel,
    RecurringLessonSeriesModel,
    ScheduleEventModel,
    StudentProfileModel,
    TeacherBookingExceptionModel,
    TeacherBookingSettingsModel,
    TutorStudentLinkModel,
)


def event_value(
    item: ScheduleEventModel,
    student_name: str | None = None,
    teacher_name: str | None = None,
) -> ScheduleEvent:
    return ScheduleEvent(
        id=item.id, teacher_id=item.teacher_id, profile_id=item.profile_id,
        kind=item.kind, status=item.status, title=item.title, notes=item.notes,
        starts_at=item.starts_at, ends_at=item.ends_at, time_zone=item.time_zone,
        student_name=student_name, teacher_name=teacher_name,
        recurrence_series_id=item.recurrence_series_id,
        recurrence_key=item.recurrence_key,
    )


class ScheduleRepositoryMixin:
    def teachers_with_recurring_lessons(self) -> list[int]:
        return list(self.db.scalars(select(RecurringLessonSeriesModel.teacher_id).where(
            RecurringLessonSeriesModel.active.is_(True),
        ).distinct()).all())

    def parent_owns_child(self, parent_id: int, child_id: int) -> bool:
        return self.db.scalar(select(UserModel.id).where(
            UserModel.id == child_id, UserModel.parent_id == parent_id,
            UserModel.role == "child",
        )) is not None

    def booking_settings(self, teacher_id: int) -> dict | None:
        row = self.db.get(TeacherBookingSettingsModel, teacher_id)
        if not row:
            return None
        return {key: getattr(row, key) for key in (
            "teacher_id", "enabled", "time_zone", "weekly_hours", "duration_minutes",
            "buffer_minutes", "min_notice_minutes", "horizon_days", "cancel_notice_minutes",
            "reschedule_notice_minutes",
        )}

    def save_booking_settings(self, teacher_id: int, fields: dict) -> dict:
        row = self.db.get(TeacherBookingSettingsModel, teacher_id)
        if row is None:
            row = TeacherBookingSettingsModel(teacher_id=teacher_id)
            self.db.add(row)
        for key, value in fields.items():
            setattr(row, key, value)
        self.db.flush()
        return self.booking_settings(teacher_id)

    def replace_booking_exceptions(self, teacher_id: int, exceptions: list[dict]) -> None:
        self.db.execute(delete(TeacherBookingExceptionModel).where(
            TeacherBookingExceptionModel.teacher_id == teacher_id,
        ))
        self.db.add_all(TeacherBookingExceptionModel(teacher_id=teacher_id, **item)
                        for item in exceptions)

    def booking_exceptions(self, teacher_id: int, date_from: str, date_to: str) -> list[dict]:
        rows = self.db.scalars(select(TeacherBookingExceptionModel).where(
            TeacherBookingExceptionModel.teacher_id == teacher_id,
            TeacherBookingExceptionModel.local_date >= date_from,
            TeacherBookingExceptionModel.local_date <= date_to,
        ).order_by(TeacherBookingExceptionModel.local_date,
                   TeacherBookingExceptionModel.starts_at)).all()
        return [{"local_date": row.local_date, "starts_at": row.starts_at,
                 "ends_at": row.ends_at, "available": row.available} for row in rows]

    def booking_teachers(self, account_id: int) -> list[dict]:
        rows = self.db.execute(
            select(StudentProfileModel, UserModel.name)
            .join(TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == StudentProfileModel.tutor_id)
                & (TutorStudentLinkModel.student_id == StudentProfileModel.account_id))
            .join(UserModel, UserModel.id == StudentProfileModel.tutor_id)
            .where(StudentProfileModel.account_id == account_id,
                   StudentProfileModel.archived.is_(False),
                   TutorStudentLinkModel.status == "active")
            .order_by(UserModel.name)
        ).all()
        return [{"teacher_id": profile.tutor_id, "teacher_name": teacher_name,
                 "profile_id": profile.id, "student_name": profile.name}
                for profile, teacher_name in rows]

    def child_profile_for_teacher(self, parent_id: int, child_id: int, teacher_id: int) -> dict | None:
        row = self.db.execute(
            select(StudentProfileModel, UserModel.name)
            .join(UserModel, UserModel.id == StudentProfileModel.tutor_id)
            .join(TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == StudentProfileModel.tutor_id)
                & (TutorStudentLinkModel.student_id == StudentProfileModel.account_id))
            .where(StudentProfileModel.account_id == child_id,
                   StudentProfileModel.tutor_id == teacher_id,
                   StudentProfileModel.archived.is_(False),
                   TutorStudentLinkModel.status == "active",
                   UserModel.role == "teacher")
        ).first()
        child = self.db.get(UserModel, child_id)
        if not row or not child or child.parent_id != parent_id or child.role != "child":
            return None
        profile, teacher_name = row
        return {"teacher_id": teacher_id, "teacher_name": teacher_name,
                "profile_id": profile.id, "student_name": profile.name,
                "account_id": child_id}

    def learner_profile_for_teacher(self, account_id: int, teacher_id: int) -> dict | None:
        row = self.db.execute(
            select(StudentProfileModel, UserModel.name)
            .join(UserModel, UserModel.id == StudentProfileModel.tutor_id)
            .join(TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == StudentProfileModel.tutor_id)
                & (TutorStudentLinkModel.student_id == StudentProfileModel.account_id))
            .where(StudentProfileModel.account_id == account_id,
                   StudentProfileModel.tutor_id == teacher_id,
                   StudentProfileModel.archived.is_(False),
                   TutorStudentLinkModel.status == "active")
        ).first()
        if not row:
            return None
        profile, teacher_name = row
        return {"teacher_id": teacher_id, "teacher_name": teacher_name,
                "profile_id": profile.id, "student_name": profile.name,
                "account_id": account_id}

    def student_profiles_for_account(self, account_id: int) -> list[StudentProfile]:
        rows = self.db.scalars(select(StudentProfileModel).where(
            StudentProfileModel.account_id == account_id,
            StudentProfileModel.archived.is_(False),
        )).all()
        return [StudentProfile(
            id=row.id, tutor_id=row.tutor_id, account_id=row.account_id,
            name=row.name, level=row.level, notes=row.notes,
            archived=row.archived, created_at=row.created_at,
        ) for row in rows]

    def lock_teacher_schedule(self, teacher_id: int) -> None:
        # A row write serializes overlap checks for this teacher on PostgreSQL and SQLite.
        self.db.execute(
            update(UserModel).where(UserModel.id == teacher_id).values(id=UserModel.id)
        )

    def conflicting_schedule_event(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> bool:
        return bool(self.schedule_conflicts(teacher_id, starts_at, ends_at, exclude_id))

    def schedule_conflicts(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> list[dict]:
        query = select(ScheduleEventModel).where(
            ScheduleEventModel.teacher_id == teacher_id,
            ScheduleEventModel.status == "active",
            ScheduleEventModel.starts_at < ends_at,
            ScheduleEventModel.ends_at > starts_at,
        )
        if exclude_id is not None:
            query = query.where(ScheduleEventModel.id != exclude_id)
        rows = self.db.scalars(query.order_by(ScheduleEventModel.starts_at)).all()
        return [{
            "starts_at": item.starts_at.isoformat(), "ends_at": item.ends_at.isoformat(),
            "title": item.title,
        } for item in rows]

    def schedule_event(self, event_id: int) -> ScheduleEvent | None:
        item = self.db.get(ScheduleEventModel, event_id)
        return event_value(item) if item else None

    def teacher_schedule_events(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
    ) -> list[ScheduleEvent]:
        rows = self.db.execute(
            select(ScheduleEventModel, StudentProfileModel.name)
            .outerjoin(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .where(
                ScheduleEventModel.teacher_id == teacher_id,
                ScheduleEventModel.starts_at < ends_at,
                ScheduleEventModel.ends_at > starts_at,
            )
            .order_by(ScheduleEventModel.starts_at, ScheduleEventModel.id)
        ).all()
        return [event_value(item, student_name) for item, student_name in rows]

    def upcoming_teacher_lessons(
        self, teacher_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]:
        rows = self.db.execute(
            select(ScheduleEventModel, StudentProfileModel.name)
            .join(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .where(
                ScheduleEventModel.teacher_id == teacher_id,
                ScheduleEventModel.kind == "lesson",
                ScheduleEventModel.status == "active",
                ScheduleEventModel.starts_at >= now,
            )
            .order_by(ScheduleEventModel.starts_at, ScheduleEventModel.id)
            .limit(limit)
        ).all()
        return [event_value(item, student_name) for item, student_name in rows]

    def learner_schedule_events(
        self, account_id: int, starts_at: datetime, ends_at: datetime,
    ) -> list[ScheduleEvent]:
        rows = self.db.execute(
            select(ScheduleEventModel, UserModel.name)
            .join(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .join(
                TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == ScheduleEventModel.teacher_id)
                & (TutorStudentLinkModel.student_id == account_id),
            )
            .join(UserModel, UserModel.id == ScheduleEventModel.teacher_id)
            .where(
                StudentProfileModel.account_id == account_id,
                TutorStudentLinkModel.status == "active",
                ScheduleEventModel.kind == "lesson",
                ScheduleEventModel.status == "active",
                ScheduleEventModel.starts_at < ends_at,
                ScheduleEventModel.ends_at > starts_at,
            )
            .order_by(ScheduleEventModel.starts_at, ScheduleEventModel.id)
        ).all()
        return [event_value(item, teacher_name=teacher_name) for item, teacher_name in rows]

    def upcoming_learner_lessons(
        self, account_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]:
        rows = self.db.execute(
            select(ScheduleEventModel, UserModel.name)
            .join(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .join(
                TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == ScheduleEventModel.teacher_id)
                & (TutorStudentLinkModel.student_id == account_id),
            )
            .join(UserModel, UserModel.id == ScheduleEventModel.teacher_id)
            .where(
                StudentProfileModel.account_id == account_id,
                TutorStudentLinkModel.status == "active",
                ScheduleEventModel.kind == "lesson",
                ScheduleEventModel.status == "active",
                ScheduleEventModel.starts_at >= now,
            )
            .order_by(ScheduleEventModel.starts_at, ScheduleEventModel.id)
            .limit(limit)
        ).all()
        return [event_value(item, teacher_name=teacher_name) for item, teacher_name in rows]

    def upcoming_child_lessons(
        self, parent_id: int, child_id: int, now: datetime, limit: int,
    ) -> list[ScheduleEvent]:
        child = aliased(UserModel)
        rows = self.db.execute(
            select(ScheduleEventModel, UserModel.name)
            .join(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .join(TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == ScheduleEventModel.teacher_id)
                & (TutorStudentLinkModel.student_id == child_id))
            .join(UserModel, UserModel.id == ScheduleEventModel.teacher_id)
            .join(child, child.id == StudentProfileModel.account_id)
            .where(child.id == child_id, StudentProfileModel.account_id == child_id,
                   child.parent_id == parent_id,
                   child.role == "child", TutorStudentLinkModel.status == "active",
                   ScheduleEventModel.kind == "lesson", ScheduleEventModel.status == "active",
                   ScheduleEventModel.starts_at >= now)
            .order_by(ScheduleEventModel.starts_at, ScheduleEventModel.id)
            .limit(limit)
        ).all()
        return [event_value(item, teacher_name=teacher_name) for item, teacher_name in rows]

    def create_schedule_event(self, fields: dict) -> ScheduleEvent:
        item = ScheduleEventModel(**fields)
        self.db.add(item)
        self.commit_schedule()
        return event_value(item)

    def active_recurring_series(self, teacher_id: int) -> list[dict]:
        rows = self.db.scalars(select(RecurringLessonSeriesModel).where(
            RecurringLessonSeriesModel.teacher_id == teacher_id,
            RecurringLessonSeriesModel.active.is_(True),
        )).all()
        return [{
            "id": row.id, "teacher_id": row.teacher_id, "profile_id": row.profile_id,
            "title": row.title, "notes": row.notes, "time_zone": row.time_zone,
            "local_start": row.local_start, "duration_minutes": row.duration_minutes,
            "rrule": row.rrule, "materialized_through": row.materialized_through,
        } for row in rows]

    def create_recurring_series(self, fields: dict, occurrences: list[dict]) -> ScheduleEvent:
        self.lock_teacher_schedule(fields["teacher_id"])
        for occurrence in occurrences:
            conflicts = self.schedule_conflicts(
                fields["teacher_id"], occurrence["starts_at"], occurrence["ends_at"],
            )
            if conflicts:
                self.db.rollback()
                raise ScheduleConflict([{
                    **conflict,
                    "requested_start": occurrence["starts_at"].isoformat(),
                    "requested_end": occurrence["ends_at"].isoformat(),
                } for conflict in conflicts])
        series = RecurringLessonSeriesModel(**fields)
        self.db.add(series)
        self.db.flush()
        items = []
        for occurrence in occurrences:
            item = ScheduleEventModel(**occurrence, recurrence_series_id=series.id)
            self.db.add(item)
            items.append(item)
        self.commit_schedule()
        return event_value(items[0])

    def materialize_recurring_occurrences(self, series_id: int, occurrences: list[dict]) -> None:
        if not occurrences:
            return
        series = self.db.get(RecurringLessonSeriesModel, series_id)
        if not series or not series.active:
            return
        self.lock_teacher_schedule(series.teacher_id)
        keys = [item["recurrence_key"] for item in occurrences]
        existing = set(self.db.scalars(select(ScheduleEventModel.recurrence_key).where(
            ScheduleEventModel.recurrence_series_id == series_id,
            ScheduleEventModel.recurrence_key.in_(keys),
        )).all())
        exceptions = {row.recurrence_key: row for row in self.db.scalars(select(
            RecurringLessonExceptionModel
        ).where(
            RecurringLessonExceptionModel.series_id == series_id,
            RecurringLessonExceptionModel.recurrence_key.in_(keys),
        )).all()}
        additions = []
        conflicts = []
        for occurrence in occurrences:
            key = occurrence["recurrence_key"]
            if key in existing:
                continue
            exception = exceptions.get(key)
            if exception and exception.action == "cancelled":
                continue
            values = {**occurrence, "recurrence_series_id": series_id}
            if exception and exception.action == "moved":
                values["starts_at"], values["ends_at"] = exception.starts_at, exception.ends_at
            conflicts.extend({
                **conflict, "requested_start": values["starts_at"].isoformat(),
                "requested_end": values["ends_at"].isoformat(),
            } for conflict in self.schedule_conflicts(
                series.teacher_id, values["starts_at"], values["ends_at"],
            ))
            additions.append(ScheduleEventModel(**values))
        if conflicts:
            raise ScheduleConflict(conflicts)
        self.db.add_all(additions)
        try:
            self.commit_schedule()
        except InvalidInput:
            raise
        if occurrences:
            series.materialized_through = max(item["starts_at"] for item in occurrences)
            self.db.commit()

    def recurring_exception(self, series_id: int, key: str) -> RecurringLessonExceptionModel | None:
        return self.db.scalar(select(RecurringLessonExceptionModel).where(
            RecurringLessonExceptionModel.series_id == series_id,
            RecurringLessonExceptionModel.recurrence_key == key,
        ))

    def save_recurring_exception(
        self, series_id: int, key: str, action: str,
        starts_at: datetime | None = None, ends_at: datetime | None = None,
    ) -> None:
        row = self.recurring_exception(series_id, key)
        if row is None:
            row = RecurringLessonExceptionModel(
                series_id=series_id, recurrence_key=key, action=action,
                starts_at=starts_at, ends_at=ends_at,
            )
            self.db.add(row)
        else:
            row.action, row.starts_at, row.ends_at = action, starts_at, ends_at
        self.db.commit()

    def update_occurrence_with_exception(
        self, event_id: int, fields: dict, series_id: int, key: str,
        action: str, starts_at: datetime | None = None, ends_at: datetime | None = None,
    ) -> ScheduleEvent:
        item = self.db.get(ScheduleEventModel, event_id)
        for name, value in fields.items():
            setattr(item, name, value)
        row = self.recurring_exception(series_id, key)
        if row is None:
            self.db.add(RecurringLessonExceptionModel(
                series_id=series_id, recurrence_key=key, action=action,
                starts_at=starts_at, ends_at=ends_at,
            ))
        else:
            row.action, row.starts_at, row.ends_at = action, starts_at, ends_at
        self.commit_schedule()
        return event_value(item)

    def cancel_occurrence_with_exception(self, event_id: int, series_id: int, key: str) -> None:
        item = self.db.get(ScheduleEventModel, event_id)
        item.status = "cancelled"
        row = self.recurring_exception(series_id, key)
        if row is None:
            self.db.add(RecurringLessonExceptionModel(
                series_id=series_id, recurrence_key=key, action="cancelled",
            ))
        else:
            row.action, row.starts_at, row.ends_at = "cancelled", None, None
        self.commit_schedule()

    def update_schedule_event(self, event_id: int, fields: dict) -> ScheduleEvent:
        item = self.db.get(ScheduleEventModel, event_id)
        for key, value in fields.items():
            setattr(item, key, value)
        self.commit_schedule()
        return event_value(item)

    def commit_schedule(self) -> None:
        try:
            self.db.commit()
        except IntegrityError as error:
            self.db.rollback()
            if getattr(error.orig, "sqlstate", None) == "23P01":
                raise InvalidInput("schedule_conflict") from error
            raise
