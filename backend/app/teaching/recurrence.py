"""RRULE helpers for bounded, local-time recurrence expansion."""

from datetime import date, datetime, timedelta

from dateutil.rrule import rrulestr


def build_rrule(
    frequency: str, interval: int, weekdays: list[str] | None,
    end_date: date | None, count: int | None,
) -> str:
    parts = [f"FREQ={frequency}", f"INTERVAL={interval}"]
    if frequency == "WEEKLY" and weekdays:
        parts.append(f"BYDAY={','.join(weekdays)}")
    if end_date:
        parts.append(f"UNTIL={end_date:%Y%m%d}T235959")
    if count:
        parts.append(f"COUNT={count}")
    return ";".join(parts)


def occurrence_starts(
    local_start: datetime, rule: str, start: datetime, end: datetime,
) -> list[datetime]:
    """Return local wall times in [start,end); callers cap ranges to 366 days."""
    recurrence = rrulestr(f"RRULE:{rule}", dtstart=local_start)
    return list(recurrence.between(start, end - timedelta(microseconds=1), inc=True))


def recurrence_key(value: datetime) -> str:
    return value.replace(second=0, microsecond=0).isoformat(timespec="minutes")
