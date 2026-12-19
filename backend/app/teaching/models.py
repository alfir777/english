from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time import utcnow

if TYPE_CHECKING:
    from app.auth.models import UserModel
    from app.learning.models import LessonModel


class AssignmentModel(Base):
    __tablename__ = "assignments"
    id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"))
    feedback: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    learner: Mapped["UserModel"] = relationship(foreign_keys=[learner_id])
    teacher: Mapped["UserModel"] = relationship(foreign_keys=[teacher_id])
    lesson: Mapped["LessonModel"] = relationship()


class TutorStudentLinkModel(Base):
    __tablename__ = "tutor_student_links"
    __table_args__ = (
        UniqueConstraint("tutor_id", "student_id"),
        CheckConstraint("status IN ('active', 'revoked')", name="ck_tutor_student_link_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="active")
    approved_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    approved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StudentProfileModel(Base):
    __tablename__ = "student_profiles"
    __table_args__ = (UniqueConstraint("tutor_id", "account_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    level: Mapped[str] = mapped_column(String(2), default="A1")
    notes: Mapped[str] = mapped_column(Text, default="")
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StudentInvitationModel(Base):
    __tablename__ = "student_invitations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'accepted', 'revoked')",
            name="ck_student_invitation_status",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    token: Mapped[str] = mapped_column(String(128), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    accepted_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))


class StudentNoteModel(Base):
    __tablename__ = "student_notes"

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ScheduleEventModel(Base):
    __tablename__ = "schedule_events"
    __table_args__ = (
        CheckConstraint("kind IN ('lesson', 'blocked')", name="ck_schedule_event_kind"),
        CheckConstraint("status IN ('active', 'cancelled')", name="ck_schedule_event_status"),
        CheckConstraint("ends_at > starts_at", name="ck_schedule_event_times"),
        Index("ix_schedule_events_teacher_interval", "teacher_id", "starts_at", "ends_at"),
        UniqueConstraint("recurrence_series_id", "recurrence_key", name="uq_schedule_occurrence"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    profile_id: Mapped[int | None] = mapped_column(ForeignKey("student_profiles.id"))
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False)
    recurrence_series_id: Mapped[int | None] = mapped_column(ForeignKey("recurring_lesson_series.id"))
    recurrence_key: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RecurringLessonSeriesModel(Base):
    __tablename__ = "recurring_lesson_series"
    __table_args__ = (
        CheckConstraint("interval > 0", name="ck_recurring_series_interval"),
        CheckConstraint("duration_minutes BETWEEN 15 AND 480", name="ck_recurring_series_duration"),
        CheckConstraint("(ends_at IS NULL) OR (count IS NULL)", name="ck_recurring_series_end_mode"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False)
    local_start: Mapped[datetime] = mapped_column(DateTime(), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(nullable=False)
    rrule: Mapped[str] = mapped_column(String(500), nullable=False)
    interval: Mapped[int] = mapped_column(nullable=False, default=1)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime())
    count: Mapped[int | None] = mapped_column()
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    materialized_through: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RecurringLessonExceptionModel(Base):
    __tablename__ = "recurring_lesson_exceptions"
    __table_args__ = (
        UniqueConstraint("series_id", "recurrence_key", name="uq_recurring_exception"),
        CheckConstraint("action IN ('cancelled', 'moved')", name="ck_recurring_exception_action"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    series_id: Mapped[int] = mapped_column(ForeignKey("recurring_lesson_series.id", ondelete="CASCADE"), nullable=False)
    recurrence_key: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(20), nullable=False)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TeacherBookingSettingsModel(Base):
    __tablename__ = "teacher_booking_settings"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    weekly_hours: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(default=60, nullable=False)
    buffer_minutes: Mapped[int] = mapped_column(default=0, nullable=False)
    min_notice_minutes: Mapped[int] = mapped_column(default=1440, nullable=False)
    horizon_days: Mapped[int] = mapped_column(default=60, nullable=False)
    cancel_notice_minutes: Mapped[int] = mapped_column(default=1440, nullable=False)
    reschedule_notice_minutes: Mapped[int] = mapped_column(default=1440, nullable=False)


class TeacherBookingExceptionModel(Base):
    __tablename__ = "teacher_booking_exceptions"
    __table_args__ = (Index("ix_teacher_booking_exception_date", "teacher_id", "local_date"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    local_date: Mapped[str] = mapped_column(String(10), nullable=False)
    starts_at: Mapped[str | None] = mapped_column(String(5))
    ends_at: Mapped[str | None] = mapped_column(String(5))
    available: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
