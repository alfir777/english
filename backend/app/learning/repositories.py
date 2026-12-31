from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.auth.models import UserModel
from app.core.entities import Attempt, Exercise, Lesson
from app.learning.models import (
    AttemptModel,
    ExerciseModel,
    HomeworkSubmission,
    LessonModel,
)
from app.teaching.models import AssignmentModel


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
        source_block_position=item.source_block_position,
        lesson_owner_id=item.lesson.owner_id,
        lesson_archived=item.lesson.archived_at is not None,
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
        material_uid=item.material_uid,
        owner_id=item.owner_id,
        category=item.category,
        topic=item.topic,
        topic_position=item.topic_position,
        material_position=item.material_position,
        duration_minutes=item.duration_minutes,
        content_schema_version=item.content_schema_version,
        content_blocks=tuple(item.content_blocks or []),
        exercises=tuple(
            exercise_value(ex, published=item.published) for ex in item.exercises
        ),
    )


class LearningRepositoryMixin:
    def lessons(self, *, published_only: bool = False) -> list[Lesson]:
        statement = select(LessonModel).options(selectinload(LessonModel.exercises))
        if published_only:
            statement = statement.where(
                LessonModel.published.is_(True), LessonModel.archived_at.is_(None),
                LessonModel.owner_id.is_(None),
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

    def replace_block_exercises(self, lesson_id: int, blocks: list[dict]) -> None:
        old = self.db.scalars(select(ExerciseModel).where(
            ExerciseModel.lesson_id == lesson_id,
            ExerciseModel.source_block_position.is_not(None),
        )).all()
        for exercise in old:
            self.db.delete(exercise)
        position = self.db.scalar(
            select(func.max(ExerciseModel.position)).where(ExerciseModel.lesson_id == lesson_id)
        ) or 0
        for block_position, block in enumerate(blocks):
            raw_options = block.get("options")
            options = [option.strip() for option in raw_options if isinstance(option, str) and option.strip()] if isinstance(raw_options, list) else []
            block_type = block.get("type")
            if block_type == "choice":
                kind = "choice"
                answer = block.get("answer")
                valid = (
                    isinstance(block.get("options"), list)
                    and len(options) >= 2
                    and isinstance(answer, str)
                    and answer.strip()
                    and answer in options
                )
            elif block_type == "fill_gaps":
                kind = "text"
                answers = block.get("answers")
                answer = answers[0] if isinstance(answers, list) and answers else None
                valid = isinstance(answer, str) and bool(answer.strip())
                options = []
            else:
                continue
            if not isinstance(block.get("prompt"), str) or not block["prompt"].strip() or not valid:
                continue
            position += 1
            self.db.add(ExerciseModel(
                lesson_id=lesson_id, position=position, kind=kind,
                prompt=block["prompt"], options=options,
                answer=answer, explanation=block.get("explanation", ""),
                source_block_position=block_position,
            ))
        self.db.flush()

    def update_lesson(self, lesson_id: int, fields: dict[str, object]) -> None:
        item = self.db.get(LessonModel, lesson_id)
        for key, value in fields.items():
            setattr(item, key, value)

    def library_materials(
        self, viewer, *, query: str = "", level: str | None = None,
        category: str | None = None, topic: str | None = None,
        library_type: str | None = None, status: str | None = None,
        sort: str = "position", offset: int = 0, limit: int = 50,
    ) -> tuple[list[Lesson], int]:
        """List only the materials the current role may discover."""
        from app.core.errors import Forbidden

        conditions = []
        if viewer.is_superuser:
            if library_type == "personal":
                conditions.append(LessonModel.owner_id.is_not(None))
            else:
                conditions.append(LessonModel.owner_id.is_(None))
        elif viewer.role == "teacher":
            conditions.append(
                or_(
                    LessonModel.owner_id.is_(None)
                    & LessonModel.published.is_(True)
                    & LessonModel.archived_at.is_(None),
                    LessonModel.owner_id == viewer.id,
                )
            )
            if library_type == "system":
                conditions.append(LessonModel.owner_id.is_(None))
            elif library_type == "personal":
                conditions.append(LessonModel.owner_id == viewer.id)
        elif viewer.role in {"adult", "child", "parent"}:
            learner_ids = [viewer.id]
            if viewer.role == "parent":
                learner_ids = list(
                    self.db.scalars(select(UserModel.id).where(UserModel.parent_id == viewer.id)).all()
                )
            assigned_ids = select(AssignmentModel.lesson_id).join(
                LessonModel, LessonModel.id == AssignmentModel.lesson_id
            ).where(
                AssignmentModel.learner_id.in_(learner_ids),
                or_(LessonModel.owner_id.is_(None), LessonModel.owner_id == AssignmentModel.teacher_id),
            )
            conditions.extend((
                LessonModel.published.is_(True),
                LessonModel.archived_at.is_(None),
                or_(LessonModel.owner_id.is_(None), LessonModel.id.in_(assigned_ids)),
            ))
            if library_type == "personal":
                conditions.append(LessonModel.owner_id.is_not(None))
            elif library_type == "system":
                conditions.append(LessonModel.owner_id.is_(None))
            if status not in {None, "published"}:
                return [], 0
        else:
            raise Forbidden("access_denied")

        if level:
            conditions.append(LessonModel.level == level)
        if category:
            conditions.append(LessonModel.category == category)
        if topic:
            conditions.append(LessonModel.topic == topic)
        if status == "draft":
            conditions.extend((LessonModel.published.is_(False), LessonModel.archived_at.is_(None)))
        elif status == "published":
            conditions.extend((LessonModel.published.is_(True), LessonModel.archived_at.is_(None)))
        elif status == "archived":
            conditions.append(LessonModel.archived_at.is_not(None))
        if query:
            pattern = f"%{query.strip()[:100]}%"
            conditions.append(or_(LessonModel.title.ilike(pattern), LessonModel.topic.ilike(pattern)))

        statement = select(LessonModel).where(*conditions)
        total = self.db.scalar(select(func.count()).select_from(statement.subquery())) or 0
        ordering = (
            (LessonModel.title.asc(), LessonModel.id.asc())
            if sort == "title"
            else (LessonModel.category, LessonModel.level, LessonModel.topic_position,
                  LessonModel.material_position, LessonModel.id)
        )
        items = self.db.scalars(
            statement.options(selectinload(LessonModel.exercises))
            .order_by(*ordering)
            .offset(offset).limit(limit)
        ).all()
        return [lesson_value(item) for item in items], total

    def lessons_for_learner(self, learner_id: int) -> list[Lesson]:
        assigned_ids = select(AssignmentModel.lesson_id).join(
            LessonModel, LessonModel.id == AssignmentModel.lesson_id
        ).where(
            AssignmentModel.learner_id == learner_id,
            or_(LessonModel.owner_id.is_(None), LessonModel.owner_id == AssignmentModel.teacher_id),
        )
        items = self.db.scalars(
            select(LessonModel).options(selectinload(LessonModel.exercises)).where(
                LessonModel.published.is_(True), LessonModel.archived_at.is_(None),
                or_(LessonModel.owner_id.is_(None), LessonModel.id.in_(assigned_ids)),
            ).order_by(LessonModel.level, LessonModel.position, LessonModel.id)
        ).all()
        return [lesson_value(item) for item in items]

    def library_material(self, viewer, material_id: int) -> Lesson | None:
        conditions = [LessonModel.id == material_id]
        if viewer.is_superuser:
            conditions.append(LessonModel.owner_id.is_(None))
        elif viewer.role == "teacher":
            conditions.append(or_(
                LessonModel.owner_id == viewer.id,
                (LessonModel.owner_id.is_(None) & LessonModel.published.is_(True) & LessonModel.archived_at.is_(None)),
            ))
        elif viewer.role in {"adult", "child", "parent"}:
            learner_ids = [viewer.id]
            if viewer.role == "parent":
                learner_ids = list(self.db.scalars(select(UserModel.id).where(UserModel.parent_id == viewer.id)).all())
            assigned_ids = select(AssignmentModel.lesson_id).join(
                LessonModel, LessonModel.id == AssignmentModel.lesson_id
            ).where(
                AssignmentModel.learner_id.in_(learner_ids),
                or_(LessonModel.owner_id.is_(None), LessonModel.owner_id == AssignmentModel.teacher_id),
            )
            conditions.extend((
                LessonModel.published.is_(True), LessonModel.archived_at.is_(None),
                or_(LessonModel.owner_id.is_(None), LessonModel.id.in_(assigned_ids)),
            ))
        else:
            return None
        item = self.db.scalar(
            select(LessonModel).options(selectinload(LessonModel.exercises)).where(*conditions)
        )
        return lesson_value(item)

    def library_uid_exists(self, material_uid: str, *, except_id: int | None = None) -> bool:
        statement = select(LessonModel.id).where(LessonModel.material_uid == material_uid)
        if except_id is not None:
            statement = statement.where(LessonModel.id != except_id)
        return self.db.scalar(statement.limit(1)) is not None

    def library_material_by_uid(self, material_uid: str) -> Lesson | None:
        item = self.db.scalar(select(LessonModel).options(selectinload(LessonModel.exercises)).where(
            LessonModel.material_uid == material_uid
        ))
        return lesson_value(item)

    def next_lesson_position(self, level: str) -> int:
        return (self.db.scalar(select(func.max(LessonModel.position)).where(LessonModel.level == level)) or 0) + 1

    def copy_library_material(self, source_id: int, owner_id: int, fields: dict[str, object]) -> Lesson | None:
        source = self.db.scalar(
            select(LessonModel).options(selectinload(LessonModel.exercises)).where(LessonModel.id == source_id)
        )
        if source is None or source.owner_id is not None or not source.published or source.archived_at is not None:
            return None
        clone = LessonModel(
            material_uid=fields["material_uid"], owner_id=owner_id,
            level=source.level, position=self.next_lesson_position(source.level),
            title=fields.get("title", source.title), objective=source.objective,
            theory=source.theory, adult_examples=source.adult_examples,
            child_examples=source.child_examples, homework=source.homework,
            published=False, category=source.category, topic=source.topic,
            topic_position=source.topic_position, duration_minutes=source.duration_minutes,
            material_position=source.material_position,
            content_schema_version=source.content_schema_version,
            content_blocks=list(source.content_blocks or []),
        )
        self.db.add(clone)
        self.db.flush()
        for exercise in source.exercises:
            self.db.add(ExerciseModel(
                lesson_id=clone.id, position=exercise.position, kind=exercise.kind,
                prompt=exercise.prompt, options=list(exercise.options or []),
                answer=exercise.answer, explanation=exercise.explanation,
                source_block_position=exercise.source_block_position,
            ))
        self.db.flush()
        return lesson_value(clone)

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
