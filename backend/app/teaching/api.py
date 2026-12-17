from fastapi import APIRouter, Depends, Request

from app.auth.api import establish_session
from app.auth.dependencies import check_csrf, current_user, session_user
from app.core.entities import User
from app.core.schemas import CsrfBody
from app.http import localized_response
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


@router.get("")
def teacher_dashboard(
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    return teacher.dashboard(user)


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
