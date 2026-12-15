from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.http import localized_response
from app.learning.dependencies import get_learning
from app.learning.schemas import AttemptBody, HomeworkBody
from app.learning.use_cases import LearningService

router = APIRouter()


@router.get("/dashboard")
def dashboard(
    learning: LearningService = Depends(get_learning),
    user: User | None = Depends(current_user),
):
    return learning.dashboard(user)


@router.get("/lessons/{lesson_id}")
def get_lesson(
    lesson_id: int,
    learning: LearningService = Depends(get_learning),
    user: User | None = Depends(current_user),
):
    return learning.lesson(user, lesson_id)


@router.post("/exercises/{exercise_id}/attempts")
def submit_attempt(
    request: Request,
    exercise_id: int,
    body: AttemptBody,
    learning: LearningService = Depends(get_learning),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    result = learning.submit_attempt(user, exercise_id, body.response)
    return localized_response(
        request,
        "correct_answer" if result["correct"] else "incorrect_answer",
        result,
    )


@router.post("/assignments/{assignment_id}/homework")
def submit_homework(
    request: Request,
    assignment_id: int,
    body: HomeworkBody,
    learning: LearningService = Depends(get_learning),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    learning.submit_homework(user, assignment_id, body.text)
    return localized_response(request, "homework_sent")
