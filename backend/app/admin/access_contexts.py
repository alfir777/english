"""Use cases for short lived account impersonation and learner preview."""

from datetime import datetime, timedelta, timezone

from app.admin.services import require_admin
from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.rules import require_role


class AccessContextService:
    def __init__(self, repo):
        self.repo = repo

    def start_impersonation(
        self, actor: User | None, target_id: int, reason: str, token_hash: str
    ) -> dict:
        actor = require_admin(actor)
        target = self.repo.user(target_id)
        reason = reason.strip()
        if not 10 <= len(reason) <= 500:
            raise InvalidInput("impersonation_reason_required")
        if (
            not target
            or target.id == actor.id
            or target.role not in {"adult", "child"}
            or target.is_superuser
            or target.is_blocked
            or target.must_change_password
        ):
            raise Forbidden("impersonation_target_forbidden")
        now = datetime.now(timezone.utc)
        context = self.repo.create_access_context(
            token_hash=token_hash,
            mode="admin_impersonation",
            actor_id=actor.id,
            actor_auth_version=actor.auth_version,
            target_id=target.id,
            target_auth_version=target.auth_version,
            student_profile_id=None,
            reason=reason,
            started_at=now,
            expires_at=now + timedelta(minutes=30),
        )
        self.repo.record_admin_action(
            actor.id,
            "user.impersonation_started",
            "user",
            target.id,
            {
                "context_id": context.id,
                "reason": reason,
                "started_at": now.isoformat(),
                "expires_at": context.expires_at.isoformat(),
            },
        )
        self.repo.commit()
        return {"context": context, "target": target}

    def start_teacher_preview(
        self, teacher: User | None, profile_id: int, token_hash: str
    ) -> dict:
        teacher = require_role(teacher, "teacher")
        if teacher.is_superuser:
            raise Forbidden("preview_forbidden")
        profile = self.repo.student_profile(profile_id)
        if not profile or profile.tutor_id != teacher.id or profile.archived:
            raise NotFound("student_profile_not_found")
        target = self.repo.user(profile.account_id) if profile.account_id else None
        if target and (
            target.role not in {"adult", "child"}
            or target.is_blocked
            or target.must_change_password
            or not self.repo.active_link(teacher.id, target.id)
        ):
            raise Forbidden("preview_forbidden")
        now = datetime.now(timezone.utc)
        context = self.repo.create_access_context(
            token_hash=token_hash,
            mode="teacher_preview",
            actor_id=teacher.id,
            actor_auth_version=teacher.auth_version,
            target_id=target.id if target else None,
            target_auth_version=target.auth_version if target else None,
            student_profile_id=profile.id,
            reason=None,
            started_at=now,
            expires_at=now + timedelta(minutes=30),
        )
        self.repo.commit()
        return {"context": context, "target": target, "profile": profile}

    def context(self, token_hash: str):
        return self.repo.access_context(token_hash)

    def end(self, context, ended_by: int) -> None:
        now = datetime.now(timezone.utc)
        self.repo.end_access_context(context, now)
        if context.mode == "admin_impersonation":
            self.repo.record_admin_action(
                context.actor_id,
                "user.impersonation_ended",
                "user",
                context.target_id,
                {
                    "context_id": context.id,
                    "ended_by": ended_by,
                    "started_at": context.started_at.isoformat(),
                    "ended_at": now.isoformat(),
                    "reason": context.reason,
                },
            )
        self.repo.commit()
