from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.admin.models import AccessContextModel, AdminAuditEventModel
from app.auth.models import UserModel
from app.learning.models import AttemptModel, ExerciseModel, LessonModel
from app.teaching.models import (
    AssignmentModel,
    StudentProfileModel,
    TutorStudentLinkModel,
)


def admin_user_data(user: UserModel) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "name": user.name,
        "role": user.role,
        "is_superuser": user.is_superuser,
        "is_blocked": user.is_blocked,
        "level": user.level,
        "parent_id": user.parent_id,
        "created_at": user.created_at,
        "can_impersonate": (
            not user.is_superuser
            and not user.is_blocked
            and not user.must_change_password
            and user.role in {"adult", "child"}
        ),
    }


class AdminRepositoryMixin:
    def access_context(self, token_hash: str) -> AccessContextModel | None:
        return self.db.scalar(
            select(AccessContextModel).where(
                AccessContextModel.token_hash == token_hash,
                AccessContextModel.ended_at.is_(None),
            )
        )

    def create_access_context(self, **values) -> AccessContextModel:
        item = AccessContextModel(**values)
        self.db.add(item)
        self.db.flush()
        return item

    def end_access_context(self, item: AccessContextModel, ended_at) -> None:
        item.ended_at = ended_at

    @staticmethod
    def _admin_user_filters(query: str, role: str | None, status: str | None):
        filters = []
        if query:
            pattern = f"%{query}%"
            filters.append(
                or_(
                    UserModel.name.ilike(pattern),
                    UserModel.email.ilike(pattern),
                    UserModel.username.ilike(pattern),
                )
            )
        if role == "admin":
            filters.append(UserModel.is_superuser.is_(True))
        elif role:
            filters.extend((UserModel.role == role, UserModel.is_superuser.is_(False)))
        if status == "blocked":
            filters.append(UserModel.is_blocked.is_(True))
        elif status == "active":
            filters.append(UserModel.is_blocked.is_(False))
        return filters

    def admin_users(
        self, query: str, limit: int, offset: int,
        role: str | None = None, status: str | None = None,
    ) -> list[dict]:
        filters = self._admin_user_filters(query, role, status)
        statement = select(UserModel).where(*filters)
        items = self.db.scalars(
            statement.order_by(UserModel.id).offset(offset).limit(limit)
        ).all()
        return [admin_user_data(item) for item in items]

    def admin_user_count(
        self, query: str, role: str | None = None, status: str | None = None,
    ) -> int:
        filters = self._admin_user_filters(query, role, status)
        return self.db.scalar(select(func.count(UserModel.id)).where(*filters)) or 0

    def admin_user(self, user_id: int) -> dict | None:
        item = self.db.get(UserModel, user_id)
        return admin_user_data(item) if item else None

    def update_admin_user(self, user_id: int, fields: dict) -> dict:
        item = self.db.get(UserModel, user_id)
        if "role" in fields and fields["role"] != item.role:
            item.role = fields["role"]
            item.auth_version += 1
        if "is_blocked" in fields and fields["is_blocked"] != item.is_blocked:
            item.is_blocked = fields["is_blocked"]
            item.auth_version += 1
        if "name" in fields:
            item.name = fields["name"]
        self.db.flush()
        return admin_user_data(item)

    def has_role_dependencies(self, user_id: int) -> bool:
        queries = (
            select(UserModel.id).where(UserModel.parent_id == user_id),
            select(TutorStudentLinkModel.id).where(
                or_(
                    TutorStudentLinkModel.tutor_id == user_id,
                    TutorStudentLinkModel.student_id == user_id,
                )
            ),
            select(AssignmentModel.id).where(
                or_(AssignmentModel.teacher_id == user_id, AssignmentModel.learner_id == user_id)
            ),
            select(StudentProfileModel.id).where(
                or_(StudentProfileModel.tutor_id == user_id, StudentProfileModel.account_id == user_id)
            ),
            select(AttemptModel.id).where(AttemptModel.learner_id == user_id),
        )
        return any(
            self.db.scalar(statement.limit(1)) is not None for statement in queries
        )

    def record_admin_action(
        self, actor_id: int, action: str, target_type: str, target_id: int,
        details: dict | None = None,
    ) -> None:
        self.db.add(
            AdminAuditEventModel(
                actor_id=actor_id,
                action=action,
                target_type=target_type,
                target_id=target_id,
                details=details or {},
            )
        )

    def admin_audit_events(self, limit: int, offset: int) -> list[dict]:
        items = self.db.scalars(
            select(AdminAuditEventModel)
            .order_by(AdminAuditEventModel.id.desc())
            .offset(offset)
            .limit(limit)
        ).all()
        return [
            {
                "id": item.id,
                "actor_id": item.actor_id,
                "action": item.action,
                "target_type": item.target_type,
                "target_id": item.target_id,
                "details": item.details,
                "created_at": item.created_at,
            }
            for item in items
        ]

    def archive_lesson(self, lesson_id: int, at) -> None:
        item = self.db.get(LessonModel, lesson_id)
        item.archived_at = at
        item.published = False

    def lesson_has_activity(self, lesson_id: int) -> bool:
        assigned = self.db.scalar(
            select(AssignmentModel.id).where(AssignmentModel.lesson_id == lesson_id).limit(1)
        )
        attempted = self.db.scalar(
            select(AttemptModel.id)
            .join(ExerciseModel, ExerciseModel.id == AttemptModel.exercise_id)
            .where(ExerciseModel.lesson_id == lesson_id)
            .limit(1)
        )
        return assigned is not None or attempted is not None

    def delete_lesson(self, lesson_id: int) -> None:
        item = self.db.scalar(
            select(LessonModel)
            .options(selectinload(LessonModel.exercises))
            .where(LessonModel.id == lesson_id)
        )
        self.db.delete(item)

