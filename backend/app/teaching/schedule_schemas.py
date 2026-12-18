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
