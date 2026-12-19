from fastapi import APIRouter, BackgroundTasks, Depends, Request

from app.auth.dependencies import (
    check_csrf,
    csrf_token,
    get_identity,
    get_mailer,
    session_user,
)
from app.auth.schemas import (
    LoginBody,
    PasswordResetConfirmBody,
    PasswordResetRequestBody,
    RecoveryCodeBody,
    RegisterBody,
)
from app.auth.use_cases import IdentityService
from app.core.entities import User
from app.core.i18n import preferred_language
from app.core.ports import ResetEmailSender
from app.core.schemas import CsrfBody
from app.core.serializers import public_user
from app.http import localized_response

router = APIRouter()


def establish_session(request: Request, user: User) -> dict:
    request.session.clear()
    request.session["user_id"] = user.id
    request.session["auth_version"] = user.auth_version
    return {"user": public_user(user), "csrf": csrf_token(request)}


@router.get("/session")
def session(
    request: Request,
    identity: IdentityService = Depends(get_identity),
    user: User | None = Depends(session_user),
):
    return {
        "csrf": csrf_token(request),
        "user": public_user(user),
        "access_mode": getattr(request.state, "access_mode", None),
        "signup_open": identity.signup_open(),
    }


@router.post("/login")
def login(
    request: Request, body: LoginBody, identity: IdentityService = Depends(get_identity)
):
    check_csrf(request, body.csrf)
    return establish_session(request, identity.login(body.identifier, body.password))


@router.post("/register")
def register(
    request: Request,
    body: RegisterBody,
    identity: IdentityService = Depends(get_identity),
):
    check_csrf(request, body.csrf)
    return establish_session(
        request, identity.register(body.email, body.name, body.password, body.role)
    )


@router.post("/password-reset/request")
def request_password_reset(
    request: Request,
    body: PasswordResetRequestBody,
    background: BackgroundTasks,
    identity: IdentityService = Depends(get_identity),
    mailer: ResetEmailSender = Depends(get_mailer),
):
    check_csrf(request, body.csrf)
    result = identity.request_password_reset(body.email)
    if result:
        background.add_task(
            mailer.send_reset,
            *result,
            preferred_language(request.headers.get("accept-language")),
        )
    return localized_response(request, "reset_requested")


@router.post("/password-reset/confirm")
def confirm_password_reset(
    request: Request,
    body: PasswordResetConfirmBody,
    identity: IdentityService = Depends(get_identity),
):
    check_csrf(request, body.csrf)
    identity.confirm_password_reset(body.token, body.password)
    request.session.clear()
    return localized_response(request, "password_changed")


@router.post("/logout")
def logout(request: Request, body: CsrfBody):
    check_csrf(request, body.csrf)
    request.session.clear()
    return {"ok": True}


@router.post("/password-reset/code")
def reset_with_recovery_code(
    request: Request,
    body: RecoveryCodeBody,
    identity: IdentityService = Depends(get_identity),
):
    check_csrf(request, body.csrf)
    identity.recover_with_code(body.username, body.code, body.password)
    request.session.clear()
    return localized_response(request, "password_changed")
