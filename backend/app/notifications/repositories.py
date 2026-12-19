from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.auth.models import UserModel
from app.core.time import as_utc
from app.notifications.models import NotificationModel
from app.teaching.models import ScheduleEventModel, StudentProfileModel


class NotificationsRepositoryMixin:
    def upcoming_lesson_reminders(self, starts_at: datetime, ends_at: datetime) -> list[dict]:
        rows = self.db.execute(
            select(ScheduleEventModel, StudentProfileModel.account_id,
                   StudentProfileModel.name, UserModel.name, UserModel.parent_id)
            .join(StudentProfileModel, StudentProfileModel.id == ScheduleEventModel.profile_id)
            .join(UserModel, UserModel.id == ScheduleEventModel.teacher_id)
            .where(ScheduleEventModel.kind == "lesson",
                   ScheduleEventModel.status == "active",
                   ScheduleEventModel.starts_at >= starts_at,
                   ScheduleEventModel.starts_at < ends_at,
                   StudentProfileModel.account_id.is_not(None))
            .order_by(ScheduleEventModel.starts_at)
        ).all()
        return [{"event_id": event.id, "account_id": account_id,
                 "student_name": student_name, "teacher_name": teacher_name,
                 "parent_id": parent_id, "starts_at": event.starts_at,
                 "time_zone": event.time_zone} for event, account_id, student_name,
                 teacher_name, parent_id in rows]
    def create_notification(self, fields: dict) -> None:
        self.db.add(NotificationModel(**fields))
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            existing = self.db.scalar(select(NotificationModel.id).where(
                NotificationModel.recipient_id == fields["recipient_id"],
                NotificationModel.event_key == fields["event_key"],
            ))
            if existing is None:
                raise

    def notifications(
        self, recipient_id: int, offset: int, limit: int, unread_only: bool,
    ) -> tuple[list[dict], int]:
        query = select(NotificationModel).where(NotificationModel.recipient_id == recipient_id)
        if unread_only:
            query = query.where(NotificationModel.read_at.is_(None))
        total = self.db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items = self.db.scalars(
            query.order_by(NotificationModel.created_at.desc(), NotificationModel.id.desc())
            .offset(offset).limit(limit)
        ).all()
        return ([{
            "id": item.id, "event_key": item.event_key,
            "event_type": item.event_type, "data": item.data,
            "related_type": item.related_type, "related_id": item.related_id,
            "created_at": as_utc(item.created_at).isoformat(),
            "read_at": as_utc(item.read_at).isoformat() if item.read_at else None,
        } for item in items], total)

    def unread_notification_count(self, recipient_id: int) -> int:
        return self.db.scalar(select(func.count()).select_from(NotificationModel).where(
            NotificationModel.recipient_id == recipient_id,
            NotificationModel.read_at.is_(None),
        )) or 0

    def mark_notification_read(self, recipient_id: int, notification_id: int, at: datetime) -> bool:
        result = self.db.execute(
            update(NotificationModel).where(
                NotificationModel.id == notification_id,
                NotificationModel.recipient_id == recipient_id,
                NotificationModel.read_at.is_(None),
            ).values(read_at=at)
        )
        self.db.commit()
        return bool(result.rowcount)

    def mark_all_notifications_read(self, recipient_id: int, at: datetime) -> int:
        result = self.db.execute(
            update(NotificationModel).where(
                NotificationModel.recipient_id == recipient_id,
                NotificationModel.read_at.is_(None),
            ).values(read_at=at)
        )
        self.db.commit()
        return int(result.rowcount or 0)
