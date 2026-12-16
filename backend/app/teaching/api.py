from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.http import localized_response
from app.teaching.dependencies import get_teacher
from app.teaching.schemas import (
    AssignBody,
    ExerciseBody,
    FeedbackBody,
    LessonBody,
    NewLessonBody,
    SignupBody,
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


@router.patch("/signup")
def toggle_signup(
    request: Request,
    body: SignupBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    return localized_response(request, "changes_saved", teacher.toggle_signup(user, body.open))


@router.post("/lessons")
def create_lesson(
    request: Request,
    body: NewLessonBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    return localized_response(
        request,
        "saved",
        teacher.create_lesson(user, body.model_dump(exclude={"csrf"})),
    )


@router.patch("/lessons/{lesson_id}")
def edit_lesson(
    request: Request,
    lesson_id: int,
    body: LessonBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    teacher.edit_lesson(user, lesson_id, body.model_dump(exclude={"csrf"}))
    return localized_response(request, "saved")


@router.patch("/exercises/{exercise_id}")
def edit_exercise(
    request: Request,
    exercise_id: int,
    body: ExerciseBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    teacher.edit_exercise(user, exercise_id, body.model_dump(exclude={"csrf"}))
    return localized_response(request, "saved")


@router.post("/lessons/{lesson_id}/exercises")
def add_exercise(
    request: Request,
    lesson_id: int,
    body: ExerciseBody,
    teacher: TeacherService = Depends(get_teacher),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    teacher.add_exercise(user, lesson_id, body.model_dump(exclude={"csrf"}))
    return localized_response(request, "saved")
