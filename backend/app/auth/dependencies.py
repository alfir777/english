import hmac
import secrets

from fastapi import Depends, Request

from app.auth.ports import AuthRepository
from app.auth.use_cases import IdentityService
from app.core.config import get_settings
from app.core.entities import User
from app.core.errors import Forbidden
from app.core.mail import SmtpResetEmailSender
from app.core.ports import ResetEmailSender
from app.core.security import hasher
from app.dependencies import get_repo


def get_identity(repo: AuthRepository = Depends(get_repo)) -> IdentityService:
    return IdentityService(repo, hasher, get_settings().app_config)


def get_mailer() -> ResetEmailSender:
    return SmtpResetEmailSender(get_settings())


def session_user(
    request: Request, identity: IdentityService = Depends(get_identity)
) -> User | None:
    return identity.current_user(
        request.session.get("user_id"), request.session.get("auth_version")
    )


def current_user(user: User | None = Depends(session_user)) -> User | None:
    if user and user.must_change_password:
        raise Forbidden("password_change_required")
    return user


def csrf_token(request: Request) -> str:
    if "csrf" not in request.session:
        request.session["csrf"] = secrets.token_urlsafe(32)
    return request.session["csrf"]


def check_csrf(request: Request, value: str) -> None:
    if not value or not hmac.compare_digest(value, request.session.get("csrf", "")):
        raise Forbidden("invalid_csrf")
