"""Notification orchestration. Delivery failures never escape into business flows."""

import logging
from datetime import datetime, timezone
from typing import Protocol

from app.core.entities import User
from app.core.errors import Unauthenticated

from .templates import NotificationType, render

logger = logging.getLogger(__name__)


class NotificationsRepository(Protocol):
    def create_notification(self, fields: dict) -> None: ...
    def notifications(self, recipient_id: int, offset: int, limit: int, unread_only: bool) -> tuple[list[dict], int]: ...
    def unread_notification_count(self, recipient_id: int) -> int: ...
    def mark_notification_read(self, recipient_id: int, notification_id: int, at: datetime) -> bool: ...
    def mark_all_notifications_read(self, recipient_id: int, at: datetime) -> int: ...
    def rollback(self) -> None: ...


class NotificationService:
    def __init__(self, repo: NotificationsRepository):
        self.repo = repo

    def notify(
        self, recipient_id: int | None, event_type: NotificationType,
        event_key: str, data: dict, related_type: str | None = None,
        related_id: int | None = None,
    ) -> None:
        if recipient_id is None:
            return
        try:
            self.repo.create_notification({
                "recipient_id": recipient_id,
                "event_key": event_key[:180],
                "event_type": event_type.value,
                "data": data,
                "related_type": related_type,
                "related_id": related_id,
            })
        except Exception:
            self.repo.rollback()
            logger.exception("Could not persist in-app notification %s", event_key)

    def best_effort(self, operation) -> None:
        """Contain failures that happen while preparing a notification as well."""
        try:
            operation()
        except Exception:
            self.repo.rollback()
            logger.exception("Could not prepare an in-app notification")

    def notify_user_and_parent(
        self, user: User, event_type: NotificationType, event_key: str,
        data: dict, related_type: str | None = None, related_id: int | None = None,
    ) -> None:
        self.notify(user.id, event_type, event_key, data, related_type, related_id)
        if user.parent_id:
            self.notify(user.parent_id, event_type, event_key, data, related_type, related_id)

    def list_for(
        self, actor: User | None, offset: int, limit: int, unread_only: bool,
        language: str,
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        rows, total = self.repo.notifications(actor.id, offset, limit, unread_only)
        return {
            "items": [
                {
                    **row,
                    **render(row["event_type"], row["data"], language),
                }
                for row in rows
            ],
            "total": total,
            "offset": offset,
            "limit": limit,
            "has_more": offset + len(rows) < total,
            "unread_count": self.repo.unread_notification_count(actor.id),
        }

    def unread_count(self, actor: User | None) -> dict[str, int]:
        if actor is None:
            raise Unauthenticated("login_required")
        return {"count": self.repo.unread_notification_count(actor.id)}

    def mark_read(self, actor: User | None, notification_id: int) -> bool:
        if actor is None:
            raise Unauthenticated("login_required")
        return self.repo.mark_notification_read(actor.id, notification_id, datetime.now(timezone.utc))

    def mark_all_read(self, actor: User | None) -> dict[str, int]:
        if actor is None:
            raise Unauthenticated("login_required")
        return {"updated": self.repo.mark_all_notifications_read(actor.id, datetime.now(timezone.utc))}
