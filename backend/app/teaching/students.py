"""Student cards and invitation scenarios."""

import secrets
from datetime import datetime, timedelta, timezone

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.rules import require_role
from app.core.serializers import public_user
from app.core.time import as_utc

from .entities import StudentInvitation, StudentProfile
from .ports import TeachingRepository

LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


def invitation_data(item: StudentInvitation) -> dict:
    status = (
        "expired"
        if item.status == "pending"
        and as_utc(item.expires_at) <= datetime.now(timezone.utc)
        else item.status
    )
    return {
        "id": item.id, "token": item.token, "status": status,
        "expires_at": item.expires_at.isoformat(),
        "created_at": item.created_at.isoformat(),
    }


class StudentService:
    def __init__(self, repo: TeachingRepository):
        self.repo = repo

    def _owned(self, teacher: User | None, profile_id: int) -> StudentProfile:
        teacher = require_role(teacher, "teacher")
        profile = self.repo.student_profile(profile_id)
        if not profile or profile.tutor_id != teacher.id:
            raise NotFound("student_profile_not_found")
        return profile

    def _status(self, profile: StudentProfile) -> str:
        if profile.account_id is not None and self.repo.active_link(
            profile.tutor_id, profile.account_id
        ):
            return "connected"
        if any(
            invitation.status == "pending"
            and as_utc(invitation.expires_at) > datetime.now(timezone.utc)
            for invitation in self.repo.student_invitations(profile.id)
        ):
            return "invited"
        return "local" if profile.account_id is None else "disconnected"

    def _data(self, profile: StudentProfile) -> dict:
        return {
            "id": profile.id, "name": profile.name, "level": profile.level,
            "notes": profile.notes, "account_id": profile.account_id,
            "status": self._status(profile), "archived": profile.archived,
            "created_at": profile.created_at.isoformat(),
        }

    def list_students(self, teacher: User | None) -> list[dict]:
        teacher = require_role(teacher, "teacher")
        return [self._data(item) for item in self.repo.student_profiles(teacher.id)]

    def detail(self, teacher: User | None, profile_id: int) -> dict:
        profile = self._owned(teacher, profile_id)
        status = self._status(profile)
        learner = (
            self.repo.user(profile.account_id)
            if status == "connected" and profile.account_id is not None
            else None
        )
        return {
            **self._data(profile),
            "learner": (
                {**public_user(learner), "progress": self.repo.progress(learner.id)}
                if learner else None
            ),
            "timeline": [
                {"id": item.id, "text": item.text, "created_at": item.created_at.isoformat()}
                for item in self.repo.student_notes(profile.id)
            ],
            "invitations": [
                invitation_data(item)
                for item in self.repo.student_invitations(profile.id)
            ],
        }

    def create(
        self, teacher: User | None, name: str, level: str, notes: str
    ) -> dict:
        teacher = require_role(teacher, "teacher")
        name, notes = name.strip(), notes.strip()
        if not 1 <= len(name) <= 120 or level not in LEVELS or len(notes) > 4000:
            raise InvalidInput("invalid_student_profile")
        profile = self.repo.create_student_profile(teacher.id, name, level, notes)
        self.repo.commit()
        return self._data(profile)

    def edit(
        self, teacher: User | None, profile_id: int,
        name: str, level: str, notes: str,
    ) -> dict:
        profile = self._owned(teacher, profile_id)
        name, notes = name.strip(), notes.strip()
        if not 1 <= len(name) <= 120 or level not in LEVELS or len(notes) > 4000:
            raise InvalidInput("invalid_student_profile")
        self.repo.update_student_profile(
            profile.id, {"name": name, "level": level, "notes": notes}
        )
        self.repo.commit()
        return self.detail(teacher, profile.id)

    def archive(
        self, teacher: User | None, profile_id: int, archived: bool
    ) -> None:
        profile = self._owned(teacher, profile_id)
        self.repo.update_student_profile(profile.id, {"archived": archived})
        if archived:
            self.repo.revoke_pending_invitations(profile.id)
            if profile.account_id is not None:
                self.repo.revoke_link(profile.tutor_id, profile.account_id)
        self.repo.commit()

    def add_note(
        self, teacher: User | None, profile_id: int, text: str
    ) -> None:
        profile = self._owned(teacher, profile_id)
        if profile.archived:
            raise Forbidden("student_profile_archived")
        text = text.strip()
        if not 1 <= len(text) <= 2000:
            raise InvalidInput("invalid_student_note")
        self.repo.add_student_note(profile.id, profile.tutor_id, text)
        self.repo.commit()

    def invite(
        self, teacher: User | None, profile_id: int, *, reissue: bool = False
    ) -> dict:
        profile = self._owned(teacher, profile_id)
        if profile.archived:
            raise Forbidden("student_profile_archived")
        if self._status(profile) == "connected":
            raise InvalidInput("student_already_connected")
        active = next(
            (
                item for item in self.repo.student_invitations(profile.id)
                if item.status == "pending"
                and as_utc(item.expires_at) > datetime.now(timezone.utc)
            ),
            None,
        )
        if active and not reissue:
            raise InvalidInput("invitation_already_pending")
        self.repo.revoke_pending_invitations(profile.id)
        item = self.repo.create_student_invitation(
            profile.id, secrets.token_urlsafe(32),
            datetime.now(timezone.utc) + timedelta(days=7),
        )
        self.repo.commit()
        return invitation_data(item)

    def revoke_invitation(
        self, teacher: User | None, profile_id: int, invitation_id: int
    ) -> None:
        profile = self._owned(teacher, profile_id)
        item = self.repo.invitation(invitation_id)
        if not item or item.profile_id != profile.id:
            raise NotFound("invitation_not_found")
        self.repo.revoke_invitation(item.id)
        self.repo.commit()

    def invitation_preview(self, token: str) -> dict:
        item = self.repo.invitation_by_token(token)
        if not item:
            raise NotFound("invitation_not_found")
        profile = self.repo.student_profile(item.profile_id)
        if not profile:
            raise NotFound("invitation_not_found")
        teacher = self.repo.user(profile.tutor_id)
        status = "revoked" if profile.archived else invitation_data(item)["status"]
        return {
            "teacher_name": teacher.name, "student_name": profile.name,
            "level": profile.level, "expires_at": item.expires_at.isoformat(),
            "status": status,
        }

    def accept(
        self, actor: User | None, token: str, child_id: int | None
    ) -> dict:
        if actor is None:
            raise Unauthenticated("login_required")
        preview = self.invitation_preview(token)
        if preview["status"] != "pending":
            raise NotFound("invitation_not_found")
        item = self.repo.invitation_by_token(token)
        profile = self.repo.student_profile(item.profile_id)
        if actor.role == "adult" and child_id is None:
            student = actor
        elif actor.role == "parent" and child_id is not None:
            student = self.repo.user(child_id)
            if not student or student.role != "child" or student.parent_id != actor.id:
                raise NotFound("child_not_found")
        else:
            raise Forbidden("invitation_role_required")
        if profile.account_id is not None and profile.account_id != student.id:
            raise InvalidInput("student_profile_account_conflict")
        existing = self.repo.student_profile_by_account(profile.tutor_id, student.id)
        if existing and existing.id != profile.id:
            raise InvalidInput("student_profile_account_conflict")
        if self.repo.active_link(profile.tutor_id, student.id):
            raise InvalidInput("student_already_connected")
        if not self.repo.consume_invitation(
            item.id, actor.id, datetime.now(timezone.utc)
        ):
            raise NotFound("invitation_not_found")
        if profile.account_id is None:
            self.repo.update_student_profile(profile.id, {"account_id": student.id})
        self.repo.activate_link(profile.tutor_id, student.id, actor.id)
        self.repo.commit()
        return {"profile_id": profile.id, "teacher_name": preview["teacher_name"]}

    def revoke_teacher_link(
        self, teacher: User | None, profile_id: int
    ) -> None:
        profile = self._owned(teacher, profile_id)
        if profile.account_id is None or self._status(profile) != "connected":
            raise NotFound("student_connection_not_found")
        self.repo.revoke_link(profile.tutor_id, profile.account_id)
        self.repo.commit()

    def _account_ids(self, actor: User | None) -> list[int]:
        if actor is None:
            raise Unauthenticated("login_required")
        if actor.role == "adult":
            return [actor.id]
        if actor.role == "parent":
            return [child.id for child in self.repo.children(actor.id)]
        raise Forbidden("access_denied")

    def connections(self, actor: User | None) -> list[dict]:
        return self.repo.active_connections(self._account_ids(actor))

    def revoke_my_link(
        self, actor: User | None, profile_id: int
    ) -> None:
        profile = self.repo.student_profile(profile_id)
        if (
            not profile or profile.account_id not in self._account_ids(actor)
            or self._status(profile) != "connected"
        ):
            raise NotFound("student_connection_not_found")
        self.repo.revoke_link(profile.tutor_id, profile.account_id)
        self.repo.commit()
