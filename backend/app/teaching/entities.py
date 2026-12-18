"""Teacher-owned student records, independent of login accounts."""

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class StudentProfile:
    id: int
    tutor_id: int
    account_id: int | None
    name: str
    level: str
    notes: str
    archived: bool
    created_at: datetime


@dataclass(frozen=True)
class StudentInvitation:
    id: int
    profile_id: int
    token: str
    status: str
    expires_at: datetime
    created_at: datetime
    accepted_at: datetime | None


@dataclass(frozen=True)
class StudentNote:
    id: int
    profile_id: int
    text: str
    created_at: datetime


@dataclass(frozen=True)
class ScheduleEvent:
    id: int
    teacher_id: int
    profile_id: int | None
    kind: str
    status: str
    title: str
    notes: str
    starts_at: datetime
    ends_at: datetime
    time_zone: str
    student_name: str | None = None
    teacher_name: str | None = None
    recurrence_series_id: int | None = None
    recurrence_key: str | None = None
