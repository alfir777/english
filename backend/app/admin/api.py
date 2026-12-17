from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import check_csrf
from app.core.config import get_settings
from app.core.entities import User
from app.core.security import hasher
from app.repositories import SqlAlchemyRepository
from app.teaching.schemas import ExerciseBody, LessonBody, NewLessonBody, SignupBody
from app.teaching.use_cases import TeacherService

from .dependencies import current_admin, get_admin_db
from .schemas import AdminBody, CreateUserBody, LessonStatusBody, UpdateUserBody
from .use_cases import AdminService

router = APIRouter(prefix="/admin", tags=["admin"])


def services(session) -> tuple[AdminService, TeacherService]:
    repo = SqlAlchemyRepository(session)
    return AdminService(repo, hasher), TeacherService(repo, get_settings().app_config)


@router.get("/overview")
async def overview(
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db)
):
    return await db.run_sync(lambda session: services(session)[0].overview(actor))


@router.get("/reports")
async def reports(
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db)
):
    return await db.run_sync(lambda session: services(session)[0].reports(actor))


@router.get("/users")
async def users(
    q: str = "", limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    actor: User = Depends(current_admin),
    db: AsyncSession = Depends(get_admin_db),
):
    return await db.run_sync(
        lambda session: services(session)[0].users(actor, q, limit, offset)
    )


@router.post("/users")
async def create_user(
    request: Request, body: CreateUserBody,
    actor: User = Depends(current_admin),
    db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    return await db.run_sync(
        lambda session: services(session)[0].create_user(
            actor, body.email, body.name, body.role, body.password
        )
    )


@router.patch("/users/{user_id}")
async def update_user(
    request: Request, user_id: int, body: UpdateUserBody,
    actor: User = Depends(current_admin),
    db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    fields = body.model_dump(exclude={"csrf"}, exclude_unset=True, exclude_none=True)
    return await db.run_sync(
        lambda session: services(session)[0].update_user(actor, user_id, fields)
    )


@router.get("/lessons")
async def lessons(
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db)
):
    return await db.run_sync(lambda session: services(session)[0].lessons(actor))


@router.get("/lessons/{lesson_id}")
async def lesson(
    lesson_id: int, actor: User = Depends(current_admin),
    db: AsyncSession = Depends(get_admin_db),
):
    return await db.run_sync(
        lambda session: services(session)[0].lesson(actor, lesson_id)
    )


@router.post("/lessons")
async def create_lesson(
    request: Request, body: NewLessonBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    return await db.run_sync(
        lambda session: services(session)[1].create_lesson(
            actor, body.model_dump(exclude={"csrf"})
        )
    )


@router.patch("/lessons/{lesson_id}")
async def update_lesson(
    request: Request, lesson_id: int, body: LessonBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    await db.run_sync(
        lambda session: services(session)[1].edit_lesson(
            actor, lesson_id, body.model_dump(exclude={"csrf"})
        )
    )
    return {"ok": True}


@router.patch("/lessons/{lesson_id}/status")
async def set_lesson_status(
    request: Request, lesson_id: int, body: LessonStatusBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    return await db.run_sync(
        lambda session: services(session)[0].set_lesson_status(
            actor, lesson_id, body.status
        )
    )


@router.delete("/lessons/{lesson_id}")
async def delete_lesson(
    request: Request, lesson_id: int, body: AdminBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    await db.run_sync(
        lambda session: services(session)[0].delete_lesson(actor, lesson_id)
    )
    return {"ok": True}


@router.post("/lessons/{lesson_id}/exercises")
async def create_exercise(
    request: Request, lesson_id: int, body: ExerciseBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    await db.run_sync(
        lambda session: services(session)[1].add_exercise(
            actor, lesson_id, body.model_dump(exclude={"csrf"})
        )
    )
    return {"ok": True}


@router.patch("/exercises/{exercise_id}")
async def update_exercise(
    request: Request, exercise_id: int, body: ExerciseBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    await db.run_sync(
        lambda session: services(session)[1].edit_exercise(
            actor, exercise_id, body.model_dump(exclude={"csrf"})
        )
    )
    return {"ok": True}


@router.get("/audit")
async def audit(
    limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    return await db.run_sync(
        lambda session: services(session)[0].audit(actor, limit, offset)
    )


@router.patch("/registration")
async def registration(
    request: Request, body: SignupBody,
    actor: User = Depends(current_admin), db: AsyncSession = Depends(get_admin_db),
):
    check_csrf(request, body.csrf)
    return await db.run_sync(
        lambda session: services(session)[1].toggle_signup(actor, body.open)
    )
