import re
from datetime import datetime, timezone

from app.admin.ports import AdminRepository
from app.admin.services import require_admin
from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.ports import PasswordHasher
from app.core.rules import validate_lesson_fields
from app.core.serializers import lesson_data
from app.learning.library import LibraryService


class AdminService:
    def __init__(self, repo: AdminRepository, hasher: PasswordHasher):
        self.repo = repo
        self.hasher = hasher

    def users(
        self, actor: User | None, query: str, limit: int, offset: int,
        role: str | None = None, status: str | None = None,
    ) -> list[dict]:
        require_admin(actor)
        return self.repo.admin_users(query.strip()[:100], limit, offset, role, status)

    def user_count(
        self, actor: User | None, query: str,
        role: str | None = None, status: str | None = None,
    ) -> int:
        require_admin(actor)
        return self.repo.admin_user_count(query.strip()[:100], role, status)

    def create_user(
        self, actor: User | None, email: str, name: str, role: str, password: str
    ) -> dict:
        actor = require_admin(actor)
        email, name = email.strip().lower(), name.strip()
        if (
            role not in {"adult", "parent", "teacher"}
            or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
            or len(email) > 320
            or not name
            or len(name) > 120
            or len(password) < 12
        ):
            raise InvalidInput("invalid_admin_user")
        if self.repo.user_by_email(email):
            raise InvalidInput("email_taken")
        created = self.repo.create_user(
            email=email, name=name, role=role,
            password_hash=self.hasher.hash(password),
        )
        self.repo.record_admin_action(
            actor.id, "user.created", "user", created.id, {"role": role}
        )
        self.repo.commit()
        return self.repo.admin_user(created.id)

    def update_user(
        self, actor: User | None, user_id: int, fields: dict
    ) -> dict:
        actor = require_admin(actor)
        current = self.repo.admin_user(user_id)
        if current is None:
            raise NotFound("user_not_found")
        if not fields or not set(fields) <= {"name", "role", "is_blocked"}:
            raise InvalidInput("invalid_admin_user")
        if "name" in fields:
            fields["name"] = fields["name"].strip()
            if not fields["name"] or len(fields["name"]) > 120:
                raise InvalidInput("invalid_admin_user")
        if "role" in fields:
            role = fields["role"]
            if role not in {"adult", "parent", "teacher", "child"}:
                raise InvalidInput("invalid_admin_user")
            if role != current["role"] and (
                current["role"] == "child"
                or role == "child"
                or self.repo.has_role_dependencies(user_id)
            ):
                raise Forbidden("role_change_conflict")
        if current["is_superuser"] and (
            fields.get("is_blocked") is True
            or ("role" in fields and fields["role"] != current["role"])
        ):
            raise Forbidden("access_denied")
        changed = {
            key: value for key, value in fields.items() if value != current[key]
        }
        if not changed:
            return current
        result = self.repo.update_admin_user(user_id, changed)
        self.repo.record_admin_action(
            actor.id, "user.updated", "user", user_id,
            {"changed": sorted(changed), "role": result["role"], "is_blocked": result["is_blocked"]},
        )
        self.repo.commit()
        return result

    def lessons(self, actor: User | None) -> list[dict]:
        require_admin(actor)
        return [lesson_data(item, include_answers=True) for item in self.repo.lessons() if item.owner_id is None]

    def overview(self, actor: User | None) -> dict:
        require_admin(actor)
        lessons = [item for item in self.repo.lessons() if item.owner_id is None]
        return {
            "registrations": self.repo.registration_count(),
            "materials": len(lessons),
            "published": sum(item.published for item in lessons),
            "signup_open": self.repo.signup_setting(),
        }

    def reports(self, actor: User | None) -> list[dict]:
        require_admin(actor)
        return [
            {"id": item.id, "user_name": item.user_name, "message": item.message}
            for item in self.repo.reports_for_admin(100)
        ]

    def lesson(self, actor: User | None, lesson_id: int) -> dict:
        require_admin(actor)
        item = self.repo.lesson(lesson_id)
        if item is None or item.owner_id is not None:
            raise NotFound("lesson_not_found")
        return lesson_data(item, include_answers=True)

    def set_lesson_status(
        self, actor: User | None, lesson_id: int, status: str
    ) -> dict:
        actor = require_admin(actor)
        item = self.repo.lesson(lesson_id)
        if item is None or item.owner_id is not None:
            raise NotFound("lesson_not_found")
        if status == "published":
            if item.archived:
                raise Forbidden("archived_lesson")
            if item.content_blocks:
                LibraryService(self.repo).update(actor, lesson_id, {"published": True})
            else:
                if not validate_lesson_fields(vars(item)):
                    raise InvalidInput("lesson_fields_required")
                if self.repo.exercise_count(lesson_id) < 2:
                    raise InvalidInput("lesson_exercises_required")
                self.repo.update_lesson(lesson_id, {"published": True})
        elif status == "archived":
            self.repo.archive_lesson(lesson_id, datetime.now(timezone.utc))
        elif status == "draft":
            self.repo.archive_lesson(lesson_id, None)
        else:
            raise InvalidInput("invalid_form")
        self.repo.record_admin_action(
            actor.id, "lesson.status_changed", "lesson", lesson_id, {"status": status}
        )
        self.repo.commit()
        return self.lesson(actor, lesson_id)

    def delete_lesson(self, actor: User | None, lesson_id: int) -> None:
        actor = require_admin(actor)
        item = self.repo.lesson(lesson_id)
        if item is None or item.owner_id is not None:
            raise NotFound("lesson_not_found")
        if item.published or self.repo.lesson_has_activity(lesson_id):
            raise Forbidden("lesson_in_use")
        self.repo.delete_lesson(lesson_id)
        self.repo.record_admin_action(
            actor.id, "lesson.deleted", "lesson", lesson_id
        )
        self.repo.commit()

    def audit(self, actor: User | None, limit: int, offset: int) -> list[dict]:
        require_admin(actor)
        return self.repo.admin_audit_events(limit, offset)
