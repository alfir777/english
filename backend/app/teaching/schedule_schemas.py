from app.core.schemas import CsrfBody


class ScheduleEventBody(CsrfBody):
    kind: str
    profile_id: int | None = None
    title: str
    notes: str = ""
    local_start: str
    duration_minutes: int
    time_zone: str


class MoveScheduleEventBody(CsrfBody):
    title: str
    notes: str = ""
    local_start: str
    duration_minutes: int
    time_zone: str
