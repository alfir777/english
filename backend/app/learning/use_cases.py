import hashlib

from app.core.entities import User
from app.core.errors import NotFound
from app.core.rules import require_role
from app.core.serializers import lesson_data
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType

from .ports import LearningRepository
from .services import grade_answer, homework_text, transcript_unlocked


class LearningService:
    def __init__(self, repo: LearningRepository):
        self.repo = repo

    def dashboard(self, user: User | None) -> dict:
        learner = require_role(user, "adult", "child")
        assignments = self.repo.assignments_for_learner(learner.id)
        return {
            "lessons": [lesson_data(x) for x in self.repo.lessons_for_learner(learner.id)],
            "progress": self.repo.progress(learner.id),
            "assignments": [
                {
                    "id": x.id,
                    "lesson_id": x.lesson_id,
                    "lesson_title": x.lesson_title,
                    "homework": x.homework,
                    "submission": x.submission,
                    "feedback": x.feedback,
                }
                for x in assignments
            ],
        }

    def lesson(self, viewer: User | None, lesson_id: int) -> dict:
        viewer = require_role(viewer, "adult", "child", "teacher")
        lesson = self.repo.lesson(lesson_id)
        if not lesson or (
            not lesson.published
            and not viewer.is_superuser
            and (
                viewer.role == "teacher"
                or not self.repo.has_assignment_for_learner(viewer.id, lesson_id)
            )
        ):
            raise NotFound("lesson_not_found")
        if (
            lesson.owner_id is not None
            and not viewer.is_superuser
            and viewer.role == "teacher"
            and lesson.owner_id != viewer.id
        ):
            raise NotFound("lesson_not_found")
        if lesson.owner_id is not None and viewer.role != "teacher":
            if (
                not lesson.published
                or lesson.archived
                or not self.repo.has_assignment_for_learner(viewer.id, lesson_id)
            ):
                raise NotFound("lesson_not_found")
        latest = {}
        attempts = []
        if viewer.role != "teacher":
            attempts = self.repo.latest_attempts(viewer.id, lesson_id)
            for attempt in attempts:
                latest.setdefault(
                    attempt.exercise_id,
                    {"response": attempt.response, "correct": attempt.correct},
                )
        release_transcript = viewer.role in {"adult", "child"} and transcript_unlocked(
            lesson.exercises, attempts
        )
        data = lesson_data(lesson, include_answers=viewer.role == "teacher", transcript_released=release_transcript)
        data["latest"] = latest
        return data

    def submit_attempt(
        self, learner: User | None, exercise_id: int, answer: str
    ) -> dict:
        learner = require_role(learner, "adult", "child")
        exercise = self.repo.exercise(exercise_id)
        if not exercise or exercise.lesson_archived or (
            not exercise.lesson_published
            and (
                exercise.lesson_owner_id is None
                or not self.repo.has_assignment_for_learner(learner.id, exercise.lesson_id)
            )
        ):
            raise NotFound("exercise_not_found")
        answer, correct = grade_answer(exercise, answer)
        self.repo.add_attempt(learner.id, exercise.id, answer, correct)
        self.repo.commit()
        return {"correct": correct, "explanation": exercise.explanation}

    def submit_homework(
        self, learner: User | None, assignment_id: int, text: str
    ) -> None:
        learner = require_role(learner, "adult", "child")
        assignment = self.repo.assignment(assignment_id)
        if not assignment or assignment.learner_id != learner.id:
            raise NotFound("assignment_not_found")
        text = homework_text(text)
        self.repo.save_homework(assignment.id, learner.id, text)
        self.repo.commit()
        event_key = hashlib.sha256(text.encode()).hexdigest()[:24]
        NotificationService(self.repo).notify(
            assignment.teacher_id,
            NotificationType.HOMEWORK_SUBMITTED,
            f"assignment:{assignment.id}:homework-submitted:{event_key}",
            {"student_name": learner.name, "lesson_title": assignment.lesson_title},
            "assignment", assignment.id,
        )
        if learner.parent_id:
            NotificationService(self.repo).notify(
                learner.parent_id, NotificationType.HOMEWORK_SUBMITTED,
                f"assignment:{assignment.id}:homework-submitted:{event_key}",
                {"student_name": learner.name, "lesson_title": assignment.lesson_title},
                "assignment", assignment.id,
            )


def seed_lessons(repo: LearningRepository, content: list[dict]) -> int:
    created = 0
    for item in content:
        if repo.lesson_at(item["level"], item["position"]):
            continue
        fields = {key: value for key, value in item.items() if key != "content_blocks"}
        fields.update({
            "category": fields.get("category", "grammar"),
            "topic": fields.get("topic", item["title"]),
            "content_schema_version": 1,
            "content_blocks": item["content_blocks"],
            "theory": "",
            "adult_examples": "",
            "child_examples": "",
            "homework": item.get("homework", ""),
        })
        lesson = repo.create_lesson(
            fields | {"published": False}
        )
        repo.replace_block_exercises(lesson.id, fields["content_blocks"])
        created += 1
    repo.commit()
    return created
