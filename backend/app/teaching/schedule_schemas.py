from pydantic import BaseModel, Field

from app.core.schemas import CsrfBody


class RecurrenceBody(BaseModel):
    frequency: str
    interval: int = Field(default=1, ge=1, le=2)
    weekdays: list[str] = Field(default_factory=list)
    end_type: str = "never"
    end_date: str | None = None
    count: int | None = Field(default=None, ge=2, le=500)


class ScheduleEventBody(CsrfBody):
    kind: str
    profile_id: int | None = None
    title: str
    notes: str = ""
    local_start: str
    duration_minutes: int
    time_zone: str
    recurrence: RecurrenceBody | None = None


class MoveScheduleEventBody(CsrfBody):
    title: str
    notes: str = ""
    local_start: str
    duration_minutes: int
    time_zone: str


class WeeklyIntervalBody(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start: str
    end: str


class BookingExceptionBody(BaseModel):
    local_date: str
    starts_at: str | None = None
    ends_at: str | None = None
    available: bool = False


class BookingSettingsBody(CsrfBody):
    enabled: bool
    time_zone: str
    weekly_hours: list[WeeklyIntervalBody] = Field(default_factory=list)
    exceptions: list[BookingExceptionBody] = Field(default_factory=list)
    duration_minutes: int = Field(ge=15, le=240)
    buffer_minutes: int = Field(ge=0, le=180)
    min_notice_minutes: int = Field(ge=0, le=10080)
    horizon_days: int = Field(ge=1, le=365)
    cancel_notice_minutes: int = Field(ge=0, le=10080)
    reschedule_notice_minutes: int = Field(ge=0, le=10080)


class BookingCreateBody(CsrfBody):
    teacher_id: int
    starts_at: str
    time_zone: str
    child_id: int | None = None


class BookingRescheduleBody(CsrfBody):
    starts_at: str
    time_zone: str
    child_id: int | None = None


class BookingCancelBody(CsrfBody):
    child_id: int | None = None
