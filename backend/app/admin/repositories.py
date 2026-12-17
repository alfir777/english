from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload

from app.admin.models import AdminAuditEventModel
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
    }


class AdminRepositoryMixin:
    def admin_users(self, query: str, limit: int, offset: int) -> list[dict]:
        statement = select(UserModel)
        if query:
            pattern = f"%{query}%"
            statement = statement.where(
                or_(
                    UserModel.name.ilike(pattern),
                    UserModel.email.ilike(pattern),
                    UserModel.username.ilike(pattern),
                )
            )
        items = self.db.scalars(
            statement.order_by(UserModel.id).offset(offset).limit(limit)
        ).all()
        return [admin_user_data(item) for item in items]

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

