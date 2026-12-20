from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import selectinload

from app.auth.models import UserModel
from app.auth.repositories import user_value
from app.core.entities import Assignment, User
from app.core.time import utcnow
from app.learning.models import HomeworkSubmission, LessonModel
from app.teaching.entities import StudentInvitation, StudentNote, StudentProfile
from app.teaching.models import (
    AssignmentModel,
    StudentInvitationModel,
    StudentNoteModel,
    StudentProfileModel,
    TutorStudentLinkModel,
)


def profile_value(item: StudentProfileModel) -> StudentProfile:
    return StudentProfile(
        id=item.id, tutor_id=item.tutor_id, account_id=item.account_id,
        name=item.name, level=item.level, notes=item.notes,
        archived=item.archived, created_at=item.created_at,
    )


def invitation_value(item: StudentInvitationModel) -> StudentInvitation:
    return StudentInvitation(
        id=item.id, profile_id=item.profile_id, token=item.token,
        status=item.status, expires_at=item.expires_at,
        created_at=item.created_at, accepted_at=item.accepted_at,
    )


def note_value(item: StudentNoteModel) -> StudentNote:
    return StudentNote(
        id=item.id, profile_id=item.profile_id,
        text=item.text, created_at=item.created_at,
    )


class TeachingRepositoryMixin:
    def student_profiles(self, teacher_id: int) -> list[StudentProfile]:
        return [
            profile_value(item)
            for item in self.db.scalars(
                select(StudentProfileModel)
                .where(StudentProfileModel.tutor_id == teacher_id)
                .order_by(StudentProfileModel.archived, StudentProfileModel.name)
            ).all()
        ]

    def student_profile(self, profile_id: int) -> StudentProfile | None:
        item = self.db.get(StudentProfileModel, profile_id)
        return profile_value(item) if item else None

    def student_profile_by_account(
        self, teacher_id: int, account_id: int
    ) -> StudentProfile | None:
        item = self.db.scalar(
            select(StudentProfileModel).where(
                StudentProfileModel.tutor_id == teacher_id,
                StudentProfileModel.account_id == account_id,
            )
        )
        return profile_value(item) if item else None

    def create_student_profile(
        self, teacher_id: int, name: str, level: str, notes: str
    ) -> StudentProfile:
        item = StudentProfileModel(
            tutor_id=teacher_id, name=name, level=level, notes=notes,
        )
        self.db.add(item)
        self.db.flush()
        return profile_value(item)

    def update_student_profile(self, profile_id: int, fields: dict) -> None:
        item = self.db.get(StudentProfileModel, profile_id)
        for key, value in fields.items():
            setattr(item, key, value)

    def claim_student_profile(self, profile_id: int, account_id: int) -> bool:
        result = self.db.execute(
            update(StudentProfileModel)
            .where(
                StudentProfileModel.id == profile_id,
                StudentProfileModel.account_id.is_(None),
                StudentProfileModel.archived.is_(False),
            )
            .values(account_id=account_id)
        )
        return result.rowcount == 1

    def student_notes(self, profile_id: int) -> list[StudentNote]:
        return [
            note_value(item)
            for item in self.db.scalars(
                select(StudentNoteModel)
                .where(StudentNoteModel.profile_id == profile_id)
                .order_by(StudentNoteModel.created_at.desc(), StudentNoteModel.id.desc())
            ).all()
        ]

    def add_student_note(self, profile_id: int, author_id: int, text: str) -> None:
        self.db.add(StudentNoteModel(
            profile_id=profile_id, author_id=author_id, text=text,
        ))

    def student_invitations(self, profile_id: int) -> list[StudentInvitation]:
        return [
            invitation_value(item)
            for item in self.db.scalars(
                select(StudentInvitationModel)
                .where(StudentInvitationModel.profile_id == profile_id)
                .order_by(StudentInvitationModel.created_at.desc(), StudentInvitationModel.id.desc())
            ).all()
        ]

    def invitation_by_token(self, token: str) -> StudentInvitation | None:
        item = self.db.scalar(
            select(StudentInvitationModel).where(StudentInvitationModel.token == token)
        )
        return invitation_value(item) if item else None

    def invitation(self, invitation_id: int) -> StudentInvitation | None:
        item = self.db.get(StudentInvitationModel, invitation_id)
        return invitation_value(item) if item else None

    def create_student_invitation(
        self, profile_id: int, token: str, expires_at
    ) -> StudentInvitation:
        item = StudentInvitationModel(
            profile_id=profile_id, token=token, expires_at=expires_at,
        )
        self.db.add(item)
        self.db.flush()
        return invitation_value(item)

    def revoke_pending_invitations(self, profile_id: int) -> None:
        self.db.execute(
            update(StudentInvitationModel)
            .where(
                StudentInvitationModel.profile_id == profile_id,
                StudentInvitationModel.status == "pending",
            )
            .values(status="revoked")
        )

    def revoke_invitation(self, invitation_id: int) -> None:
        self.db.execute(
            update(StudentInvitationModel)
            .where(
                StudentInvitationModel.id == invitation_id,
                StudentInvitationModel.status == "pending",
            )
            .values(status="revoked")
        )

    def consume_invitation(self, invitation_id: int, actor_id: int, now) -> bool:
        result = self.db.execute(
            update(StudentInvitationModel)
            .where(
                StudentInvitationModel.id == invitation_id,
                StudentInvitationModel.status == "pending",
                StudentInvitationModel.expires_at > now,
            )
            .values(status="accepted", accepted_at=now, accepted_by_user_id=actor_id)
        )
        return result.rowcount == 1

    def link_status(self, teacher_id: int, account_id: int) -> str | None:
        return self.db.scalar(
            select(TutorStudentLinkModel.status).where(
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.student_id == account_id,
            )
        )

    def activate_link(self, teacher_id: int, account_id: int, actor_id: int) -> None:
        item = self.db.scalar(
            select(TutorStudentLinkModel).where(
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.student_id == account_id,
            )
        )
        if item:
            item.status = "active"
            item.approved_by_user_id = actor_id
            item.approved_at = utcnow()
            item.revoked_at = None
        else:
            self.db.add(TutorStudentLinkModel(
                tutor_id=teacher_id, student_id=account_id,
                approved_by_user_id=actor_id, status="active",
            ))

    def revoke_link(self, teacher_id: int, account_id: int) -> None:
        self.db.execute(
            update(TutorStudentLinkModel)
            .where(
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.student_id == account_id,
                TutorStudentLinkModel.status == "active",
            )
            .values(status="revoked", revoked_at=utcnow())
        )

    def active_connections(self, account_ids: list[int]) -> list[dict]:
        if not account_ids:
            return []
        rows = self.db.execute(
            select(StudentProfileModel, UserModel.name)
            .join(UserModel, UserModel.id == StudentProfileModel.tutor_id)
            .join(
                TutorStudentLinkModel,
                (TutorStudentLinkModel.tutor_id == StudentProfileModel.tutor_id)
                & (TutorStudentLinkModel.student_id == StudentProfileModel.account_id),
            )
            .where(
                StudentProfileModel.account_id.in_(account_ids),
                TutorStudentLinkModel.status == "active",
            )
            .order_by(UserModel.name)
        ).all()
        return [
            {
                "profile_id": profile.id, "teacher_name": teacher_name,
                "account_id": profile.account_id, "student_name": profile.name,
            }
            for profile, teacher_name in rows
        ]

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
            select(AssignmentModel.id)
            .join(LessonModel, LessonModel.id == AssignmentModel.lesson_id)
            .where(
                AssignmentModel.learner_id == learner_id,
                AssignmentModel.lesson_id == lesson_id,
                or_(LessonModel.owner_id.is_(None), AssignmentModel.teacher_id == LessonModel.owner_id),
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
    ) -> int:
        item = AssignmentModel(
            learner_id=learner_id, teacher_id=teacher_id, lesson_id=lesson_id
        )
        self.db.add(item)
        self.db.flush()
        return item.id

    def set_feedback(self, assignment_id: int, feedback: str) -> None:
        self.db.get(AssignmentModel, assignment_id).feedback = feedback
