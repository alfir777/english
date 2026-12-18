"""Persistence for teacher calendars and student-visible lessons."""

from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.auth.models import UserModel
from app.core.errors import InvalidInput
from app.teaching.entities import ScheduleEvent
from app.teaching.models import (
    ScheduleEventModel,
    StudentProfileModel,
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
    )


class ScheduleRepositoryMixin:
    def lock_teacher_schedule(self, teacher_id: int) -> None:
        # A row write serializes overlap checks for this teacher on PostgreSQL and SQLite.
        self.db.execute(
            update(UserModel).where(UserModel.id == teacher_id).values(id=UserModel.id)
        )

    def conflicting_schedule_event(
        self, teacher_id: int, starts_at: datetime, ends_at: datetime,
        exclude_id: int | None = None,
    ) -> bool:
        query = select(ScheduleEventModel.id).where(
            ScheduleEventModel.teacher_id == teacher_id,
            ScheduleEventModel.status == "active",
            ScheduleEventModel.starts_at < ends_at,
            ScheduleEventModel.ends_at > starts_at,
        )
        if exclude_id is not None:
            query = query.where(ScheduleEventModel.id != exclude_id)
        return self.db.scalar(query.limit(1)) is not None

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

    def create_schedule_event(self, fields: dict) -> ScheduleEvent:
        item = ScheduleEventModel(**fields)
        self.db.add(item)
        self.commit_schedule()
        return event_value(item)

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
