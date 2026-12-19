"""Typed notification event catalog and localized message templates."""

from enum import StrEnum


class NotificationType(StrEnum):
    LESSON_SCHEDULED = "lesson_scheduled"
    LESSON_RESCHEDULED = "lesson_rescheduled"
    LESSON_CANCELLED = "lesson_cancelled"
    ASSIGNMENT_CREATED = "assignment_created"
    HOMEWORK_SUBMITTED = "homework_submitted"
    HOMEWORK_FEEDBACK = "homework_feedback"
    INVITATION_ACCEPTED = "invitation_accepted"
    LESSON_BOOKED = "lesson_booked"
    LESSON_BOOKING_CONFIRMED = "lesson_booking_confirmed"
    LESSON_REMINDER = "lesson_reminder"
    LESSON_CANCELLED_BY_LEARNER = "lesson_cancelled_by_learner"
    LESSON_RESCHEDULED_BY_LEARNER = "lesson_rescheduled_by_learner"


TEMPLATES: dict[NotificationType, dict[str, tuple[str, str]]] = {
    NotificationType.LESSON_SCHEDULED: {
        "ru": ("Новое занятие", "{teacher_name} назначил занятие на {date_label}"),
        "en": ("New lesson", "{teacher_name} scheduled a lesson for {date_label}"),
    },
    NotificationType.LESSON_RESCHEDULED: {
        "ru": ("Занятие перенесено", "{teacher_name} перенёс занятие на {date_label}"),
        "en": ("Lesson rescheduled", "{teacher_name} moved the lesson to {date_label}"),
    },
    NotificationType.LESSON_CANCELLED: {
        "ru": ("Занятие отменено", "Занятие с {teacher_name} отменено"),
        "en": ("Lesson cancelled", "Your lesson with {teacher_name} was cancelled"),
    },
    NotificationType.ASSIGNMENT_CREATED: {
        "ru": ("Новое задание", "Преподаватель назначил «{lesson_title}»"),
        "en": ("New assignment", "Your teacher assigned “{lesson_title}”"),
    },
    NotificationType.HOMEWORK_SUBMITTED: {
        "ru": ("Домашнее задание выполнено", "{student_name} отправил(а) «{lesson_title}» на проверку"),
        "en": ("Homework submitted", "{student_name} submitted “{lesson_title}” for review"),
    },
    NotificationType.HOMEWORK_FEEDBACK: {
        "ru": ("Получен комментарий", "Преподаватель проверил «{lesson_title}»"),
        "en": ("Feedback received", "Your teacher reviewed “{lesson_title}”"),
    },
    NotificationType.INVITATION_ACCEPTED: {
        "ru": ("Приглашение принято", "{student_name} подключился к вашему кабинету"),
        "en": ("Invitation accepted", "{student_name} connected to your workspace"),
    },
    NotificationType.LESSON_BOOKED: {
        "ru": ("Новая запись на занятие", "{student_name} записался(лась) на {date_label}"),
        "en": ("New lesson booking", "{student_name} booked a lesson for {date_label}"),
    },
    NotificationType.LESSON_BOOKING_CONFIRMED: {
        "ru": ("Запись подтверждена", "Занятие с {teacher_name} назначено на {date_label}"),
        "en": ("Booking confirmed", "Your lesson with {teacher_name} is scheduled for {date_label}"),
    },
    NotificationType.LESSON_REMINDER: {
        "ru": ("Скоро занятие", "Напоминание: занятие с {teacher_name} состоится {date_label}"),
        "en": ("Lesson reminder", "Reminder: your lesson with {teacher_name} is on {date_label}"),
    },
    NotificationType.LESSON_CANCELLED_BY_LEARNER: {
        "ru": ("Ученик отменил занятие", "{student_name} отменил(а) занятие"),
        "en": ("Lesson cancelled", "{student_name} cancelled a lesson"),
    },
    NotificationType.LESSON_RESCHEDULED_BY_LEARNER: {
        "ru": ("Ученик перенёс занятие", "{student_name} выбрал(а) новое время: {date_label}"),
        "en": ("Lesson rescheduled", "{student_name} chose a new time: {date_label}"),
    },
}


HREFS = {
    NotificationType.LESSON_SCHEDULED: "/schedule",
    NotificationType.LESSON_RESCHEDULED: "/schedule",
    NotificationType.LESSON_CANCELLED: "/schedule",
    NotificationType.ASSIGNMENT_CREATED: "/dashboard?view=assignments",
    NotificationType.HOMEWORK_SUBMITTED: "/dashboard?view=assignments",
    NotificationType.HOMEWORK_FEEDBACK: "/dashboard?view=assignments",
    NotificationType.INVITATION_ACCEPTED: "/dashboard",
    NotificationType.LESSON_BOOKED: "/schedule",
    NotificationType.LESSON_BOOKING_CONFIRMED: "/schedule",
    NotificationType.LESSON_REMINDER: "/schedule",
    NotificationType.LESSON_CANCELLED_BY_LEARNER: "/schedule",
    NotificationType.LESSON_RESCHEDULED_BY_LEARNER: "/schedule",
}


def render(event_type: str, data: dict, language: str) -> dict[str, str]:
    try:
        kind = NotificationType(event_type)
        title, body = TEMPLATES[kind][language]
    except (ValueError, KeyError):
        return {"title": "Notification", "body": "You have a new notification", "href": "/dashboard"}
    values = {key: str(value) for key, value in data.items()}
    return {
        "title": title,
        "body": body.format_map(_MissingValues(values)),
        "href": HREFS[kind],
    }


class _MissingValues(dict):
    def __missing__(self, key: str) -> str:
        return ""
