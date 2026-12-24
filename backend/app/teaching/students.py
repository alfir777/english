"""Student cards and invitation scenarios."""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from app.auth.services import student_account_fields
from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.ports import PasswordHasher
from app.core.rules import require_role
from app.core.security import hasher as default_hasher
from app.core.serializers import public_user
from app.core.time import as_utc
from app.notifications.service import NotificationService
from app.notifications.templates import NotificationType

from .entities import StudentInvitation, StudentProfile
from .ports import TeachingRepository

LEVELS = {"A0", "A1", "A2", "B1", "B2", "C1", "C2"}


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
    def __init__(self, repo: TeachingRepository, hasher: PasswordHasher = default_hasher):
        self.repo = repo
        self.hasher = hasher

    def _recovery_codes(self, user_id: int) -> list[str]:
        codes = [secrets.token_urlsafe(15) for _ in range(8)]
        self.repo.create_recovery_codes(
            user_id, [hashlib.sha256(code.encode()).hexdigest() for code in codes]
        )
        return codes

    def _owned(self, teacher: User | None, profile_id: int) -> StudentProfile:
        teacher = require_role(teacher, "teacher")
        profile = self.repo.student_profile(profile_id)
        if not profile or profile.tutor_id != teacher.id:
            raise NotFound("student_profile_not_found")
        return profile

    def _status(self, profile: StudentProfile) -> str:
        if profile.account_id is not None:
            account = self.repo.user(profile.account_id)
            if account and account.must_change_password:
                return "pending_activation"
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
            "account_username": (
                self.repo.user(profile.account_id).username
                if profile.account_id is not None else None
            ),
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

    def preview_local(self, teacher: User | None, profile_id: int) -> dict:
        profile = self._owned(teacher, profile_id)
        if profile.archived or profile.account_id is not None:
            raise NotFound("student_preview_not_found")
        return {
            "id": profile.id,
            "name": profile.name,
            "level": profile.level,
            "notes": profile.notes,
            "timeline": [
                {
                    "id": item.id,
                    "text": item.text,
                    "created_at": item.created_at.isoformat(),
                }
                for item in self.repo.student_notes(profile.id)
            ],
            "lessons": [],
            "assignments": [],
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

    def provision(self, teacher: User | None, profile_id: int, username: str) -> dict:
        profile = self._owned(teacher, profile_id)
        if profile.archived:
            raise Forbidden("student_profile_archived")
        if profile.account_id is not None:
            raise InvalidInput("student_account_exists")
        temporary_password = secrets.token_urlsafe(18)
        name, username, _ = student_account_fields(
            profile.name, username, temporary_password
        )
        if self.repo.user_by_username(username):
            raise InvalidInput("username_taken")
        account = self.repo.create_user(
            name=name, username=username, role="adult",
            password_hash=self.hasher.hash(temporary_password),
            must_change_password=True, provisioned_by_tutor_id=profile.tutor_id,
        )
        self.repo.revoke_pending_invitations(profile.id)
        if not self.repo.claim_student_profile(profile.id, account.id):
            raise InvalidInput("student_account_exists")
        self.repo.commit()
        return {
            "profile_id": profile.id, "username": username,
            "temporary_password": temporary_password,
        }

    def reset_pending_password(self, teacher: User | None, profile_id: int) -> dict:
        profile = self._owned(teacher, profile_id)
        if profile.archived:
            raise Forbidden("student_profile_archived")
        account = self.repo.user(profile.account_id) if profile.account_id else None
        if (
            not account or not account.must_change_password
            or account.provisioned_by_tutor_id != profile.tutor_id
        ):
            raise Forbidden("pending_password_reset_forbidden")
        temporary_password = secrets.token_urlsafe(18)
        self.repo.change_password(account.id, self.hasher.hash(temporary_password))
        self.repo.commit()
        return {"username": account.username, "temporary_password": temporary_password}

    def activation_context(self, actor: User | None) -> dict:
        if not actor or not actor.must_change_password or actor.role != "adult":
            raise Forbidden("activation_not_required")
        if actor.provisioned_by_tutor_id is None:
            raise Forbidden("activation_not_required")
        profile = self.repo.student_profile_by_account(
            actor.provisioned_by_tutor_id, actor.id
        )
        if not profile or profile.archived:
            raise Forbidden("student_profile_archived")
        teacher = self.repo.user(profile.tutor_id)
        return {
            "profile_id": profile.id, "student_name": profile.name,
            "teacher_name": teacher.name,
        }

    def activate(
        self, actor: User | None, new_password: str, consent: bool
    ) -> dict:
        context = self.activation_context(actor)
        if (
            not consent or len(new_password) < 10
            or self.hasher.verify(new_password, actor.password_hash)
        ):
            raise InvalidInput("invalid_activation")
        self.repo.complete_first_login(actor.id, self.hasher.hash(new_password))
        self.repo.activate_link(actor.provisioned_by_tutor_id, actor.id, actor.id)
        codes = self._recovery_codes(actor.id) if actor.email is None else []
        self.repo.commit()
        return {"user": self.repo.user(actor.id), "recovery_codes": codes, **context}

    def register_invited(
        self, token: str, name: str, username: str,
        password: str, email: str | None, consent: bool,
    ) -> dict:
        preview = self.invitation_preview(token)
        if preview["status"] != "pending":
            raise NotFound("invitation_not_found")
        invitation = self.repo.invitation_by_token(token)
        profile = self.repo.student_profile(invitation.profile_id)
        if profile.account_id is not None:
            raise InvalidInput("student_account_exists")
        if not consent:
            raise InvalidInput("connection_confirmation_required")
        name, username, email = student_account_fields(name, username, password, email)
        if self.repo.user_by_username(username):
            raise InvalidInput("username_taken")
        if email and self.repo.user_by_email(email):
            raise InvalidInput("email_taken")
        account = self.repo.create_user(
            name=name, username=username, email=email, role="adult",
            password_hash=self.hasher.hash(password),
        )
        if not self.repo.consume_invitation(
            invitation.id, account.id, datetime.now(timezone.utc)
        ):
            raise NotFound("invitation_not_found")
        if not self.repo.claim_student_profile(profile.id, account.id):
            raise InvalidInput("student_account_exists")
        self.repo.activate_link(profile.tutor_id, account.id, account.id)
        codes = self._recovery_codes(account.id) if email is None else []
        self.repo.commit()
        NotificationService(self.repo).best_effort(lambda: self._notify_invitation_accepted(profile, account.id, account.name))
        return {
            "user": account, "profile_id": profile.id,
            "recovery_codes": codes,
        }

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
        if self._status(profile) == "pending_activation":
            raise InvalidInput("student_pending_activation")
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
        NotificationService(self.repo).best_effort(lambda: self._notify_invitation_accepted(profile, student.id, student.name))
        return {"profile_id": profile.id, "teacher_name": preview["teacher_name"]}

    def _notify_invitation_accepted(
        self, profile: StudentProfile, account_id: int, student_name: str,
    ) -> None:
        teacher = self.repo.user(profile.tutor_id)
        if teacher:
            NotificationService(self.repo).notify(
                teacher.id, NotificationType.INVITATION_ACCEPTED,
                f"connection:{profile.tutor_id}:{account_id}:accepted",
                {"student_name": student_name}, "student_profile", profile.id,
            )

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
