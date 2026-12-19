"""Idempotent hourly job for lesson reminders; safe to invoke from cron or a task runner."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from app.core.time import as_utc, utcnow
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType
from app.teaching.schedule import ScheduleService


def send_lesson_reminders(repo, now: datetime | None = None) -> int:
    current = as_utc(now or utcnow())
    start, end = current, current + timedelta(hours=24)
    schedule = ScheduleService(repo)
    for teacher_id in repo.teachers_with_recurring_lessons():
        schedule._materialize(teacher_id, start, end)
    service = NotificationService(repo)
    sent = 0
    for item in repo.upcoming_lesson_reminders(start, end):
        try:
            local = as_utc(item["starts_at"]).astimezone(ZoneInfo(item["time_zone"]))
            data = {"teacher_name": item["teacher_name"],
                    "date_label": local.strftime("%Y-%m-%d %H:%M")}
        except Exception:
            repo.rollback()
            continue
        key = f"lesson-reminder:{item['event_id']}"
        before = repo.unread_notification_count(item["account_id"])
        service.best_effort(lambda item=item, data=data, key=key: service.notify(
            item["account_id"], NotificationType.LESSON_REMINDER, key,
            data, "schedule_event", item["event_id"],
        ))
        if item["parent_id"]:
            service.best_effort(lambda item=item, data=data, key=key: service.notify(
                item["parent_id"], NotificationType.LESSON_REMINDER,
                f"{key}:parent", data, "schedule_event", item["event_id"],
            ))
        if repo.unread_notification_count(item["account_id"]) > before:
            sent += 1
    return sent
