from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.auth.models import UserModel
from app.auth.repositories import user_value
from app.core.entities import Assignment, User
from app.learning.models import HomeworkSubmission
from app.teaching.models import AssignmentModel, TutorStudentLinkModel


class TeachingRepositoryMixin:
    def learners_for_teacher(self, teacher_id: int) -> list[User]:
        return [
            user_value(x)
            for x in self.db.scalars(
                select(UserModel)
                .join(TutorStudentLinkModel, TutorStudentLinkModel.student_id == UserModel.id)
                .where(
                    TutorStudentLinkModel.tutor_id == teacher_id,
                    TutorStudentLinkModel.status == "active",
                    UserModel.role.in_(["adult", "child"]),
                )
                .order_by(UserModel.name)
            ).all()
        ]

    def active_link(self, teacher_id: int, learner_id: int) -> bool:
        return self.db.scalar(
            select(TutorStudentLinkModel.id).where(
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.student_id == learner_id,
                TutorStudentLinkModel.status == "active",
            )
        ) is not None

    def registration_count(self) -> int:
        return (
            self.db.scalar(
                select(func.count())
                .select_from(UserModel)
                .where(UserModel.role.in_(["adult", "parent"]))
            )
            or 0
        )

    def _assignments(self, statement) -> list[Assignment]:
        items = self.db.scalars(
            statement.options(
                selectinload(AssignmentModel.learner),
                selectinload(AssignmentModel.lesson),
            )
        ).all()
        ids = [x.id for x in items]
        submissions = (
            {
                x.assignment_id: x.text
                for x in self.db.scalars(
                    select(HomeworkSubmission).where(
                        HomeworkSubmission.assignment_id.in_(ids)
                    )
                ).all()
            }
            if ids
            else {}
        )
        return [
            Assignment(
                id=x.id,
                learner_id=x.learner_id,
                teacher_id=x.teacher_id,
                lesson_id=x.lesson_id,
                lesson_title=x.lesson.title,
                homework=x.lesson.homework,
                learner_name=x.learner.name,
                feedback=x.feedback,
                submission=submissions.get(x.id),
            )
            for x in items
        ]

    def assignments_for_learner(self, learner_id: int) -> list[Assignment]:
        return self._assignments(
            select(AssignmentModel)
            .where(AssignmentModel.learner_id == learner_id)
            .order_by(AssignmentModel.created_at.desc())
        )

    def assignment(self, assignment_id: int) -> Assignment | None:
        values = self._assignments(
            select(AssignmentModel).where(AssignmentModel.id == assignment_id)
        )
        return values[0] if values else None

    def has_assignment_for_learner(self, learner_id: int, lesson_id: int) -> bool:
        return self.db.scalar(
            select(AssignmentModel.id).where(
                AssignmentModel.learner_id == learner_id,
                AssignmentModel.lesson_id == lesson_id,
            ).limit(1)
        ) is not None

    def assignments_for_teacher(self, teacher_id: int) -> list[Assignment]:
        return self._assignments(
            select(AssignmentModel)
            .join(
                TutorStudentLinkModel,
                TutorStudentLinkModel.student_id == AssignmentModel.learner_id,
            )
            .where(
                AssignmentModel.teacher_id == teacher_id,
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.status == "active",
            )
            .order_by(AssignmentModel.created_at.desc())
        )

    def assignment_for_teacher(
        self, teacher_id: int, assignment_id: int
    ) -> Assignment | None:
        values = self._assignments(
            select(AssignmentModel)
            .join(
                TutorStudentLinkModel,
                TutorStudentLinkModel.student_id == AssignmentModel.learner_id,
            )
            .where(
                AssignmentModel.id == assignment_id,
                AssignmentModel.teacher_id == teacher_id,
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.status == "active",
            )
        )
        return values[0] if values else None

    def create_assignment(
        self, learner_id: int, teacher_id: int, lesson_id: int
    ) -> None:
        self.db.add(
            AssignmentModel(
                learner_id=learner_id, teacher_id=teacher_id, lesson_id=lesson_id
            )
        )

    def set_feedback(self, assignment_id: int, feedback: str) -> None:
        self.db.get(AssignmentModel, assignment_id).feedback = feedback
