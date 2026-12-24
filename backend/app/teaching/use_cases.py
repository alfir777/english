import hashlib

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.ports import PasswordHasher
from app.core.rules import require_role, validate_lesson_fields
from app.core.serializers import lesson_data, public_user
from app.core.types import AppConfig
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType

from .ports import TeachingRepository
from .services import exercise_fields, lesson_fields


class TeacherService:
    def __init__(self, repo: TeachingRepository, config: AppConfig):
        self.repo = repo
        self.config = config

    def dashboard(self, teacher: User | None) -> dict:
        teacher = require_role(teacher, "teacher")
        learners = self.repo.learners_for_teacher(teacher.id)
        learner_data = [
            {**public_user(x), "progress": self.repo.progress(x.id)} for x in learners
        ]
        completed_lessons = sum(
            1
            for x in learner_data
            for item in x["progress"].values()
            if item["total"] and item["passed"] >= item["total"]
        )
        assignments = self.repo.assignments_for_teacher(teacher.id)
        return {
            "learners": learner_data,
            "completed_lessons": completed_lessons,
            "registrations": self.repo.registration_count() if teacher.is_superuser else None,
            "lessons": [
                lesson_data(x, include_answers=True)
                for x in self.repo.lessons(published_only=not teacher.is_superuser)
            ],
            "assignments": [
                {
                    "id": x.id,
                    "learner_id": x.learner_id,
                    "lesson_id": x.lesson_id,
                    "learner_name": x.learner_name,
                    "lesson_title": x.lesson_title,
                    "submission": x.submission,
                    "feedback": x.feedback,
                }
                for x in assignments
            ],
            "reports": [
                {"id": x.id, "user_name": x.user_name, "message": x.message}
                for x in (
                    self.repo.reports_for_admin(100)
                    if teacher.is_superuser
                    else self.repo.reports_for_teacher(teacher.id, 100)
                )
            ],
            "signup_open": self.repo.signup_setting() if teacher.is_superuser else None,
        }

    def assign(self, teacher: User | None, learner_id: int, lesson_id: int) -> None:
        teacher = require_role(teacher, "teacher")
        learner, lesson = self.repo.user(learner_id), self.repo.lesson(lesson_id)
        if (
            not learner
            or learner.role not in {"adult", "child"}
            or not self.repo.active_link(teacher.id, learner.id)
        ):
            raise NotFound("assignment_not_found")
        if (
            not lesson or not lesson.published
            or (lesson.owner_id is not None and lesson.owner_id != teacher.id)
        ):
            raise InvalidInput("invalid_assignment")
        assignment_id = self.repo.create_assignment(learner.id, teacher.id, lesson.id)
        self.repo.commit()
        NotificationService(self.repo).notify_user_and_parent(
            learner, NotificationType.ASSIGNMENT_CREATED,
            f"assignment:{assignment_id}:created",
            {"lesson_title": lesson.title, "teacher_name": teacher.name},
            "assignment", assignment_id,
        )

    def feedback(self, teacher: User | None, assignment_id: int, feedback: str) -> None:
        teacher = require_role(teacher, "teacher")
        assignment = self.repo.assignment_for_teacher(teacher.id, assignment_id)
        if not assignment:
            raise NotFound("assignment_not_found")
        self.repo.set_feedback(assignment.id, feedback.strip()[:5000])
        self.repo.commit()
        def notify_feedback() -> None:
            learner = self.repo.user(assignment.learner_id)
            if learner and feedback.strip():
                NotificationService(self.repo).notify_user_and_parent(
                    learner, NotificationType.HOMEWORK_FEEDBACK,
                    f"assignment:{assignment.id}:feedback:{hashlib.sha256(feedback.strip().encode()).hexdigest()[:24]}",
                    {"lesson_title": assignment.lesson_title},
                    "assignment", assignment.id,
                )

        NotificationService(self.repo).best_effort(notify_feedback)

    def toggle_signup(self, teacher: User | None, opened: bool) -> dict:
        teacher = require_role(teacher, "teacher")
        if not teacher.is_superuser:
            raise Forbidden("access_denied")
        if opened and self.config.production and not self.config.smtp_ready:
            raise Forbidden(
                "reset_required_for_signup"
            )
        self.repo.set_signup_setting(opened)
        self.repo.record_admin_action(
            teacher.id, "registration.changed", "setting", 0, {"open": opened}
        )
        self.repo.commit()
        return {"signup_open": opened}

    def create_lesson(self, teacher: User | None, fields: dict[str, object]) -> dict:
        teacher = require_role(teacher, "teacher")
        if not teacher.is_superuser:
            raise Forbidden("access_denied")
        if (
            fields.get("level") not in {"A0", "A1", "A2"}
            or int(fields.get("position", 0)) < 1
            or not validate_lesson_fields(fields)
        ):
            raise InvalidInput("invalid_lesson_fields")
        if self.repo.lesson_at(str(fields["level"]), int(fields["position"])):
            raise InvalidInput("lesson_position_taken")
        cleaned = lesson_fields(fields)
        lesson = self.repo.create_lesson(
            {
                "level": fields["level"],
                "position": fields["position"],
                **cleaned,
                "published": False,
            }
        )
        self.repo.record_admin_action(
            teacher.id, "lesson.created", "lesson", lesson.id,
            {"level": lesson.level, "position": lesson.position},
        )
        self.repo.commit()
        return {"id": lesson.id}

    def edit_lesson(
        self, teacher: User | None, lesson_id: int, fields: dict[str, object]
    ) -> None:
        teacher = require_role(teacher, "teacher")
        if not teacher.is_superuser:
            raise Forbidden("access_denied")
        lesson = self.repo.lesson(lesson_id)
        if not lesson or lesson.owner_id is not None:
            raise NotFound("lesson_not_found")
        if lesson.archived or self.repo.lesson_has_activity(lesson_id):
            raise Forbidden("lesson_in_use")
        if not validate_lesson_fields(fields):
            raise InvalidInput("lesson_fields_required")
        if fields.get("published") and self.repo.exercise_count(lesson_id) < 2:
            raise InvalidInput("lesson_exercises_required")
        self.repo.update_lesson(
            lesson_id,
            {**lesson_fields(fields), "published": bool(fields.get("published"))},
        )
        self.repo.record_admin_action(
            teacher.id, "lesson.updated", "lesson", lesson_id,
            {"published": bool(fields.get("published"))},
        )
        self.repo.commit()

    def edit_exercise(
        self, teacher: User | None, exercise_id: int, fields: dict[str, object]
    ) -> None:
        teacher = require_role(teacher, "teacher")
        if not teacher.is_superuser:
            raise Forbidden("access_denied")
        exercise = self.repo.exercise(exercise_id)
        if not exercise:
            raise NotFound("exercise_not_found")
        lesson = self.repo.lesson(exercise.lesson_id)
        if lesson.owner_id is not None:
            raise NotFound("exercise_not_found")
        if lesson.archived:
            raise Forbidden("archived_lesson")
        if self.repo.lesson_has_activity(exercise.lesson_id):
            raise Forbidden("lesson_in_use")
        self.repo.update_exercise(exercise_id, exercise_fields(fields))
        self.repo.record_admin_action(
            teacher.id, "exercise.updated", "exercise", exercise_id
        )
        self.repo.commit()

    def add_exercise(
        self, teacher: User | None, lesson_id: int, fields: dict[str, object]
    ) -> None:
        teacher = require_role(teacher, "teacher")
        if not teacher.is_superuser:
            raise Forbidden("access_denied")
        lesson = self.repo.lesson(lesson_id)
        if not lesson:
            raise NotFound("lesson_not_found")
        if lesson.owner_id is not None:
            raise NotFound("lesson_not_found")
        if lesson.archived or self.repo.lesson_has_activity(lesson_id):
            raise Forbidden("lesson_in_use")
        self.repo.create_exercise(lesson_id, exercise_fields(fields))
        self.repo.record_admin_action(
            teacher.id, "exercise.created", "lesson", lesson_id
        )
        self.repo.commit()


def create_teacher(
    repo: TeachingRepository,
    hasher: PasswordHasher,
    email: str,
    name: str,
    password: str,
    *,
    is_superuser: bool = False,
) -> User:
    email = email.strip().lower()
    if repo.user_by_email(email):
        raise ValueError("User already exists")
    user = repo.create_user(
        email=email,
        name=name,
        role="teacher",
        password_hash=hasher.hash(password),
        is_superuser=is_superuser,
    )
    repo.commit()
    return user
