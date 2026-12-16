from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.http import localized_response
from app.teaching.dependencies import get_teacher
from app.teaching.schemas import (
    AssignBody,
    FeedbackBody,
)
from app.teaching.use_cases import TeacherService

router = APIRouter(prefix="/teacher")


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
