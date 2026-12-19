import hashlib
import hmac
import secrets
from datetime import datetime, timezone

from fastapi import Depends, Request

from app.admin.access_contexts import AccessContextService
from app.auth.access_contexts import restore_access_session
from app.auth.ports import AuthRepository
from app.auth.use_cases import IdentityService
from app.core.config import get_settings
from app.core.entities import User
from app.core.errors import Forbidden
from app.core.mail import SmtpResetEmailSender
from app.core.ports import ResetEmailSender
from app.core.security import hasher
from app.core.time import as_utc
from app.dependencies import get_repo
from app.repositories import SqlAlchemyRepository


def get_identity(repo: AuthRepository = Depends(get_repo)) -> IdentityService:
    return IdentityService(repo, hasher, get_settings().app_config)


def get_mailer() -> ResetEmailSender:
    return SmtpResetEmailSender(get_settings())


def session_user(
    request: Request,
    identity: IdentityService = Depends(get_identity),
    repo: SqlAlchemyRepository = Depends(get_repo),
) -> User | None:
    context_token = request.session.get("access_context_token")
    if not isinstance(context_token, str):
        request.state.access_mode = None
        return identity.current_user(
            request.session.get("user_id"), request.session.get("auth_version")
        )

    contexts = AccessContextService(repo)
    context = contexts.context(hashlib.sha256(context_token.encode()).hexdigest())
    actor = (
        identity.current_user(context.actor_id, context.actor_auth_version)
        if context
        else identity.current_user(
            request.session.get("context_actor_id"),
            request.session.get("context_actor_auth_version"),
        )
    )
    now = datetime.now(timezone.utc)
    valid = bool(
        context
        and actor
        and context.ended_at is None
        and as_utc(context.expires_at) > now
        and request.session.get("context_actor_id") == context.actor_id
        and request.session.get("context_mode") == context.mode
        and request.session.get("context_target_id") == context.target_id
    )
    target = (
        identity.current_user(context.target_id, context.target_auth_version)
        if valid and context and context.target_id is not None
        else None
    )
    if valid and context:
        if context.mode == "admin_impersonation":
            valid = bool(
                actor.is_superuser
                and actor.role == "teacher"
                and target
                and target.role in {"adult", "child"}
                and not target.is_superuser
                and not target.must_change_password
            )
        elif context.mode == "teacher_preview":
            profile = repo.student_profile(context.student_profile_id)
            valid = bool(
                actor.role == "teacher"
                and not actor.is_superuser
                and profile
                and profile.tutor_id == actor.id
                and not profile.archived
                and (
                    (target and profile.account_id == target.id
                     and target.role in {"adult", "child"}
                     and repo.active_link(actor.id, target.id))
                    or (target is None and profile.account_id is None)
                )
            )
        else:
            valid = False

    if not valid:
        if context and context.ended_at is None:
            contexts.end(context, actor.id if actor else context.actor_id)
        restore_access_session(request.session, actor)
        request.state.access_mode = None
        if request.url.path != "/api/v1/session":
            raise Forbidden("access_context_expired")
        return actor

    assert context is not None and actor is not None
    if context.mode == "teacher_preview" and context.target_id is None:
        profile = repo.student_profile(context.student_profile_id)
        request.state.access_mode = {
            "type": context.mode,
            "actor_id": actor.id,
            "actor_name": actor.name,
            "target_name": profile.name if profile else "",
            "profile_id": context.student_profile_id,
            "expires_at": context.expires_at.isoformat(),
        }
        request.session["user_id"] = actor.id
        request.session["auth_version"] = actor.auth_version
        return actor

    assert target is not None
    request.state.access_mode = {
        "type": context.mode,
        "actor_id": actor.id,
        "actor_name": actor.name,
        "target_name": target.name,
        "profile_id": context.student_profile_id,
        "expires_at": context.expires_at.isoformat(),
    }
    request.session["user_id"] = target.id
    request.session["auth_version"] = target.auth_version
    return target


def current_user(user: User | None = Depends(session_user)) -> User | None:
    if user and user.must_change_password:
        raise Forbidden("password_change_required")
    return user


def csrf_token(request: Request) -> str:
    if "csrf" not in request.session:
        request.session["csrf"] = secrets.token_urlsafe(32)
    return request.session["csrf"]


def check_csrf(request: Request, value: str) -> None:
    if request.session.get("context_mode") == "teacher_preview":
        raise Forbidden("preview_read_only")
    if request.session.get("context_mode") == "admin_impersonation" and request.url.path.startswith(
        ("/api/v1/password-reset", "/api/v1/recover-with-code", "/api/v1/register")
    ):
        raise Forbidden("impersonation_security_action_forbidden")
    if not value or not hmac.compare_digest(value, request.session.get("csrf", "")):
        raise Forbidden("invalid_csrf")


def check_context_exit_csrf(request: Request, value: str) -> None:
    if not value or not hmac.compare_digest(value, request.session.get("csrf", "")):
        raise Forbidden("invalid_csrf")
