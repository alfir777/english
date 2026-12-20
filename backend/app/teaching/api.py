import hashlib
import secrets

from fastapi import APIRouter, Depends, Request

from app.admin.access_contexts import AccessContextService
from app.auth.access_contexts import restore_access_session
from app.auth.api import establish_session
from app.auth.dependencies import (
    check_context_exit_csrf,
    check_csrf,
    csrf_token,
    current_user,
    get_identity,
    session_user,
)
from app.auth.use_cases import IdentityService
from app.core.entities import User
from app.core.errors import Forbidden
from app.core.schemas import CsrfBody
from app.core.serializers import public_user
from app.dependencies import get_repo
from app.http import localized_response
from app.learning.library import LibraryService
from app.learning.library_schemas import LibraryMaterialBody, LibraryMaterialPatchBody
from app.repositories import SqlAlchemyRepository
from app.teaching.dependencies import get_student_service, get_teacher
from app.teaching.schemas import (
    AcceptInvitationBody,
    ActivateStudentBody,
    ArchiveStudentBody,
    AssignBody,
    FeedbackBody,
    ProvisionStudentBody,
    RegisterInvitedStudentBody,
    StudentNoteBody,
    StudentProfileBody,
)
from app.teaching.students import StudentService
from app.teaching.use_cases import TeacherService

router = APIRouter(prefix="/teacher")
invitations_router = APIRouter(prefix="/invitations")
connections_router = APIRouter(prefix="/connections")
account_router = APIRouter(prefix="/account")


@router.post("/students/{profile_id}/preview")
def start_student_preview(
    request: Request,
    profile_id: int,
    body: CsrfBody,
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    if request.session.get("access_context_token"):
        raise Forbidden("nested_access_context_forbidden")
    token = secrets.token_urlsafe(32)
    result = AccessContextService(repo).start_teacher_preview(
        user, profile_id, hashlib.sha256(token.encode()).hexdigest()
    )
    actor = user
    assert actor is not None
    target = result["target"]
    request.session.update(
        {
            "access_context_token": token,
            "context_mode": "teacher_preview",
            "context_actor_id": actor.id,
            "context_actor_auth_version": actor.auth_version,
            "context_target_id": target.id if target else None,
            "context_profile_id": profile_id,
            "context_reason": None,
            "user_id": target.id if target else actor.id,
            "auth_version": target.auth_version if target else actor.auth_version,
        }
    )
    return {
        "user": public_user(target or actor),
        "has_account": target is not None,
        "expires_at": result["context"].expires_at,
    }


@router.get("/students/{profile_id}/preview")
def local_student_preview(
    request: Request,
    profile_id: int,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    mode = getattr(request.state, "access_mode", None)
    if not mode or mode.get("type") != "teacher_preview" or mode.get("profile_id") != profile_id:
        raise Forbidden("preview_forbidden")
    return service.preview_local(user, profile_id)


@router.post("/preview/exit")
def end_teacher_preview(
    request: Request,
    body: CsrfBody,
    repo: SqlAlchemyRepository = Depends(get_repo),
    identity: IdentityService = Depends(get_identity),
):
    check_context_exit_csrf(request, body.csrf)
    token = request.session.get("access_context_token")
    context = (
        AccessContextService(repo).context(hashlib.sha256(token.encode()).hexdigest())
        if isinstance(token, str)
        else None
    )
    if request.session.get("context_mode") != "teacher_preview":
        raise Forbidden("access_context_not_found")
    if context and context.mode != "teacher_preview":
        raise Forbidden("access_context_not_found")
    actor = (
        identity.current_user(context.actor_id, context.actor_auth_version)
        if context and context.mode == "teacher_preview"
        else identity.current_user(
            request.session.get("context_actor_id"),
            request.session.get("context_actor_auth_version"),
        )
    )
    if context and context.mode == "teacher_preview":
        AccessContextService(repo).end(context, actor.id if actor else context.actor_id)
    restore_access_session(request.session, actor)
    return {"ok": True, "user": public_user(actor), "csrf": csrf_token(request)}


@router.get("")
def teacher_dashboard(
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    return teacher.dashboard(user)


@router.post("/library/materials")
def create_library_material(
    request: Request, body: LibraryMaterialBody,
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    return LibraryService(repo).create(user, body.model_dump(exclude={"csrf"}))


@router.patch("/library/materials/{material_id}")
def update_library_material(
    request: Request, material_id: int, body: LibraryMaterialPatchBody,
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    fields = body.model_dump(exclude={"csrf"}, exclude_unset=True, exclude_none=True)
    return LibraryService(repo).update(user, material_id, fields)


@router.post("/library/materials/{material_id}/copy")
def copy_library_material(
    request: Request, material_id: int, body: CsrfBody,
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    return LibraryService(repo).copy_system(user, material_id)


@router.post("/assignments")
def assign(
    request: Request,
    body: AssignBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    teacher.assign(user, body.learner_id, body.lesson_id)
    return localized_response(request, "changes_saved")


@router.patch("/assignments/{assignment_id}")
def feedback(
    request: Request,
    assignment_id: int,
    body: FeedbackBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    teacher.feedback(user, assignment_id, body.feedback)
    return localized_response(request, "changes_saved")


@router.get("/students")
def students(
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    return {"students": service.list_students(user)}


@router.post("/students")
def create_student(
    request: Request, body: StudentProfileBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    profile = service.create(user, body.name, body.level, body.notes)
    return localized_response(request, "changes_saved", {"student": profile})


@router.get("/students/{profile_id}")
def student_detail(
    profile_id: int,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    return service.detail(user, profile_id)


@router.post("/students/{profile_id}/provision")
def provision_student(
    request: Request, profile_id: int, body: ProvisionStudentBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    result = service.provision(user, profile_id, body.username)
    return localized_response(request, "student_access_issued", result)


@router.post("/students/{profile_id}/temporary-password")
def reset_pending_password(
    request: Request, profile_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    result = service.reset_pending_password(user, profile_id)
    return localized_response(request, "student_access_issued", result)


@router.patch("/students/{profile_id}")
def edit_student(
    request: Request, profile_id: int, body: StudentProfileBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    profile = service.edit(user, profile_id, body.name, body.level, body.notes)
    return localized_response(request, "changes_saved", {"student": profile})


@router.patch("/students/{profile_id}/archive")
def archive_student(
    request: Request, profile_id: int, body: ArchiveStudentBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.archive(user, profile_id, body.archived)
    return localized_response(request, "changes_saved")


@router.post("/students/{profile_id}/notes")
def add_student_note(
    request: Request, profile_id: int, body: StudentNoteBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.add_note(user, profile_id, body.text)
    return localized_response(request, "changes_saved")


@router.post("/students/{profile_id}/invitations")
def invite_student(
    request: Request, profile_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    invitation = service.invite(user, profile_id)
    return localized_response(request, "changes_saved", {"invitation": invitation})


@router.post("/students/{profile_id}/invitations/reissue")
def reissue_student_invitation(
    request: Request, profile_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    invitation = service.invite(user, profile_id, reissue=True)
    return localized_response(request, "changes_saved", {"invitation": invitation})


@router.post("/students/{profile_id}/invitations/{invitation_id}/revoke")
def revoke_invitation(
    request: Request, profile_id: int, invitation_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.revoke_invitation(user, profile_id, invitation_id)
    return localized_response(request, "changes_saved")


@router.post("/students/{profile_id}/connection/revoke")
def revoke_teacher_connection(
    request: Request, profile_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.revoke_teacher_link(user, profile_id)
    return localized_response(request, "changes_saved")


@invitations_router.get("/{token}")
def invitation_preview(
    token: str,
    service: StudentService = Depends(get_student_service),
):
    return service.invitation_preview(token)


@invitations_router.post("/{token}/accept")
def accept_invitation(
    request: Request, token: str, body: AcceptInvitationBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    result = service.accept(user, token, body.child_id)
    return localized_response(request, "changes_saved", result)


@invitations_router.post("/{token}/register")
def register_invited_student(
    request: Request, token: str, body: RegisterInvitedStudentBody,
    service: StudentService = Depends(get_student_service),
):
    check_csrf(request, body.csrf)
    result = service.register_invited(
        token, body.name, body.username, body.password,
        body.email, body.confirm_connection,
    )
    return {
        **establish_session(request, result["user"]),
        "profile_id": result["profile_id"],
        "recovery_codes": result["recovery_codes"],
    }


@account_router.get("/activation")
def activation_context(
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(session_user),
):
    return service.activation_context(user)


@account_router.post("/activate")
def activate_student(
    request: Request, body: ActivateStudentBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(session_user),
):
    check_csrf(request, body.csrf)
    result = service.activate(user, body.password, body.confirm_connection)
    return {
        **establish_session(request, result["user"]),
        "recovery_codes": result["recovery_codes"],
    }


@connections_router.get("")
def my_connections(
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    return {"connections": service.connections(user)}


@connections_router.post("/{profile_id}/revoke")
def revoke_my_connection(
    request: Request, profile_id: int, body: CsrfBody,
    service: StudentService = Depends(get_student_service),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    service.revoke_my_link(user, profile_id)
    return localized_response(request, "changes_saved")
