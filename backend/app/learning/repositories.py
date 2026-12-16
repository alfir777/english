from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.core.entities import Attempt, Exercise, Lesson
from app.learning.models import (
    AttemptModel,
    ExerciseModel,
    HomeworkSubmission,
    LessonModel,
)


def exercise_value(item: ExerciseModel, *, published: bool = False) -> Exercise:
    return Exercise(
        id=item.id,
        lesson_id=item.lesson_id,
        position=item.position,
        kind=item.kind,
        prompt=item.prompt,
        options=item.options,
        answer=item.answer,
        explanation=item.explanation,
        lesson_published=published,
    )


def lesson_value(item: LessonModel | None) -> Lesson | None:
    if item is None:
        return None
    return Lesson(
        id=item.id,
        level=item.level,
        position=item.position,
        title=item.title,
        objective=item.objective,
        theory=item.theory,
        adult_examples=item.adult_examples,
        child_examples=item.child_examples,
        homework=item.homework,
        published=item.published,
        archived=item.archived_at is not None,
        exercises=tuple(
            exercise_value(ex, published=item.published) for ex in item.exercises
        ),
    )


class LearningRepositoryMixin:
    def lessons(self, *, published_only: bool = False) -> list[Lesson]:
        statement = select(LessonModel).options(selectinload(LessonModel.exercises))
        if published_only:
            statement = statement.where(
                LessonModel.published.is_(True), LessonModel.archived_at.is_(None)
            )
        return [
            lesson_value(x)
            for x in self.db.scalars(
                statement.order_by(LessonModel.level, LessonModel.position)
            ).all()
        ]

    def lesson(self, lesson_id: int) -> Lesson | None:
        return lesson_value(
            self.db.scalar(
                select(LessonModel)
                .options(selectinload(LessonModel.exercises))
                .where(LessonModel.id == lesson_id)
            )
        )

    def lesson_at(self, level: str, position: int) -> Lesson | None:
        return lesson_value(
            self.db.scalar(
                select(LessonModel)
                .options(selectinload(LessonModel.exercises))
                .where(LessonModel.level == level, LessonModel.position == position)
            )
        )

    def create_lesson(self, fields: dict[str, object]) -> Lesson:
        item = LessonModel(**fields)
        self.db.add(item)
        self.db.flush()
        return lesson_value(item)

    def update_lesson(self, lesson_id: int, fields: dict[str, object]) -> None:
        item = self.db.get(LessonModel, lesson_id)
        for key, value in fields.items():
            setattr(item, key, value)

    def exercise_count(self, lesson_id: int) -> int:
        return (
            self.db.scalar(
                select(func.count())
                .select_from(ExerciseModel)
                .where(ExerciseModel.lesson_id == lesson_id)
            )
            or 0
        )

    def exercise(self, exercise_id: int) -> Exercise | None:
        item = self.db.scalar(
            select(ExerciseModel)
            .options(selectinload(ExerciseModel.lesson))
            .where(ExerciseModel.id == exercise_id)
        )
        return exercise_value(item, published=item.lesson.published) if item else None

    def create_exercise(self, lesson_id: int, fields: dict[str, object]) -> None:
        position = (
            self.db.scalar(
                select(func.max(ExerciseModel.position)).where(
                    ExerciseModel.lesson_id == lesson_id
                )
            )
            or 0
        ) + 1
        self.db.add(ExerciseModel(lesson_id=lesson_id, position=position, **fields))

    def update_exercise(self, exercise_id: int, fields: dict[str, object]) -> None:
        item = self.db.get(ExerciseModel, exercise_id)
        for key, value in fields.items():
            setattr(item, key, value)

    def progress(self, learner_id: int) -> dict[int, dict[str, int]]:
        passed = dict(
            self.db.execute(
                select(
                    ExerciseModel.lesson_id, func.count(func.distinct(ExerciseModel.id))
                )
                .join(AttemptModel, AttemptModel.exercise_id == ExerciseModel.id)
                .where(
                    AttemptModel.learner_id == learner_id, AttemptModel.correct.is_(True)
                )
                .group_by(ExerciseModel.lesson_id)
            ).all()
        )
        total = dict(
            self.db.execute(
                select(ExerciseModel.lesson_id, func.count(ExerciseModel.id)).group_by(
                    ExerciseModel.lesson_id
                )
            ).all()
        )
        return {
            lesson_id: {"passed": passed.get(lesson_id, 0), "total": count}
            for lesson_id, count in total.items()
        }

    def latest_attempts(self, learner_id: int, lesson_id: int) -> list[Attempt]:
        items = self.db.scalars(
            select(AttemptModel)
            .join(ExerciseModel)
            .where(
                AttemptModel.learner_id == learner_id,
                ExerciseModel.lesson_id == lesson_id,
            )
            .order_by(AttemptModel.id.desc())
        ).all()
        return [
            Attempt(
                exercise_id=x.exercise_id, response=x.response, correct=x.correct
            )
            for x in items
        ]

    def add_attempt(
        self, learner_id: int, exercise_id: int, response: str, correct: bool
    ) -> None:
        self.db.add(
            AttemptModel(
                learner_id=learner_id,
                exercise_id=exercise_id,
                response=response,
                correct=correct,
            )
        )

    def save_homework(self, assignment_id: int, learner_id: int, text: str) -> None:
        item = self.db.scalar(
            select(HomeworkSubmission).where(
                HomeworkSubmission.assignment_id == assignment_id
            )
        )
        if item:
            item.text = text
        else:
            self.db.add(
                HomeworkSubmission(
                    assignment_id=assignment_id, learner_id=learner_id, text=text
                )
            )
