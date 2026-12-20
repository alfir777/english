from fastapi import APIRouter, Depends, Query, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.dependencies import get_repo
from app.http import localized_response
from app.learning.dependencies import get_learning
from app.learning.library import LibraryService
from app.learning.schemas import AttemptBody, HomeworkBody
from app.learning.use_cases import LearningService
from app.repositories import SqlAlchemyRepository

router = APIRouter()


@router.get("/library/structure")
def library_structure(
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).structure(user)


@router.get("/library/materials")
def library_materials(
    q: str = Query(default="", max_length=100),
    level: str | None = Query(default=None),
    category: str | None = Query(default=None),
    topic: str | None = Query(default=None, max_length=160),
    library_type: str | None = Query(default=None, alias="type"),
    status: str | None = Query(default=None),
    sort: str = Query(default="position"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).list_materials(
        user, query=q, level=level, category=category, topic=topic,
        library_type=library_type, status=status, offset=offset, limit=limit,
        sort=sort,
    )


@router.get("/library/materials/{material_id}")
def library_material(
    material_id: int,
    user: User | None = Depends(current_user),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).material(user, material_id)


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
