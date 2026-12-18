from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType
from app.repositories import SqlAlchemyRepository


def test_notification_deduplication_isolation_read_state_and_pagination():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        first = UserModel(name="Student", role="adult", password_hash="unused")
        second = UserModel(name="Other", role="adult", password_hash="unused")
        db.add_all([first, second])
        db.commit()
        service = NotificationService(SqlAlchemyRepository(db))

        for event_id in range(3):
            service.notify(
                first.id, NotificationType.ASSIGNMENT_CREATED,
                f"assignment:{event_id}:created", {"lesson_title": f"Lesson {event_id}"},
            )
        service.notify(
            first.id, NotificationType.ASSIGNMENT_CREATED,
            "assignment:2:created", {"lesson_title": "Duplicate"},
        )

        page = service.list_for(first, 0, 2, False, "ru")
        assert page["total"] == 3
        assert page["has_more"] is True
        assert page["unread_count"] == 3
        assert page["items"][0]["title"] == "Новое задание"
        notification_id = page["items"][0]["id"]
        assert service.mark_read(second, notification_id) is False
        assert service.mark_read(first, notification_id) is True
        assert service.unread_count(first)["count"] == 2
        assert service.mark_all_read(first)["updated"] == 2
        assert service.unread_count(first)["count"] == 0
        assert service.list_for(second, 0, 20, False, "en")["total"] == 0
    engine.dispose()


def test_notification_templates_are_localized_and_have_internal_destinations():
    from app.notifications.templates import render

    data = {"teacher_name": "Anna", "date_label": "2026-12-21 15:00"}
    ru = render(NotificationType.LESSON_SCHEDULED, data, "ru")
    en = render(NotificationType.LESSON_SCHEDULED, data, "en")
    assert ru["title"] == "Новое занятие"
    assert en["title"] == "New lesson"
    assert ru["href"] == en["href"] == "/schedule"
