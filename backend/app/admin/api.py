import hashlib
import secrets

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.access_contexts import AccessContextService
from app.auth.access_contexts import restore_access_session
from app.auth.dependencies import (
    check_context_exit_csrf,
    check_csrf,
    csrf_token,
    get_identity,
)
from app.auth.use_cases import IdentityService
from app.core.config import get_settings
from app.core.entities import User
from app.core.errors import Forbidden
from app.core.schemas import CsrfBody
from app.core.security import hasher
from app.core.serializers import public_user
from app.dependencies import get_repo
from app.learning.library import LibraryService
from app.learning.library_schemas import LibraryMaterialBody, LibraryMaterialPatchBody
from app.repositories import SqlAlchemyRepository
from app.teaching.schemas import ExerciseBody, LessonBody, NewLessonBody, SignupBody
from app.teaching.use_cases import TeacherService

from .dependencies import current_admin, get_admin_db
from .schemas import (
    AdminBody,
    CreateUserBody,
    ImpersonationBody,
    LessonStatusBody,
    UpdateUserBody,
)
from .use_cases import AdminService

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/library/structure")
def admin_library_structure(
    actor: User = Depends(current_admin), repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).structure(actor)


@router.get("/library/materials")
def admin_library_materials(
    q: str = Query(default="", max_length=100),
    level: str | None = Query(default=None),
    category: str | None = Query(default=None),
    topic: str | None = Query(default=None, max_length=160),
    status: str | None = Query(default=None),
    sort: str = Query(default="position"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    actor: User = Depends(current_admin), repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).list_materials(
        actor, query=q, level=level, category=category, topic=topic,
        library_type="system", status=status, offset=offset, limit=limit,
        sort=sort,
    )


@router.get("/library/materials/{material_id}")
def admin_library_material(
    material_id: int, actor: User = Depends(current_admin),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    return LibraryService(repo).material(actor, material_id)


@router.post("/library/materials")
def create_admin_library_material(
    request: Request, body: LibraryMaterialBody,
    actor: User = Depends(current_admin), repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    return LibraryService(repo).create(actor, body.model_dump(exclude={"csrf"}))


@router.patch("/library/materials/{material_id}")
def update_admin_library_material(
    request: Request, material_id: int, body: LibraryMaterialPatchBody,
    actor: User = Depends(current_admin), repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    fields = body.model_dump(exclude={"csrf"}, exclude_unset=True, exclude_none=True)
    return LibraryService(repo).update(actor, material_id, fields)


@router.post("/users/{user_id}/impersonate")
def start_impersonation(
    request: Request,
    user_id: int,
    body: ImpersonationBody,
    actor: User = Depends(current_admin),
    repo: SqlAlchemyRepository = Depends(get_repo),
):
    check_csrf(request, body.csrf)
    if request.session.get("access_context_token"):
        raise Forbidden("nested_access_context_forbidden")
    token = secrets.token_urlsafe(32)
    result = AccessContextService(repo).start_impersonation(
        actor, user_id, body.reason, hashlib.sha256(token.encode()).hexdigest()
    )
    target = result["target"]
    request.session.update(
        {
            "access_context_token": token,
            "context_mode": "admin_impersonation",
            "context_actor_id": actor.id,
            "context_actor_auth_version": actor.auth_version,
            "context_target_id": target.id,
            "context_reason": body.reason.strip(),
            "user_id": target.id,
            "auth_version": target.auth_version,
        }
    )
    return {"user": public_user(target), "expires_at": result["context"].expires_at}


@router.post("/impersonation/exit")
def end_impersonation(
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
    if request.session.get("context_mode") != "admin_impersonation":
        raise Forbidden("access_context_not_found")
    if context and context.mode != "admin_impersonation":
        raise Forbidden("access_context_not_found")
    actor = (
        identity.current_user(context.actor_id, context.actor_auth_version)
        if context and context.mode == "admin_impersonation"
        else identity.current_user(
            request.session.get("context_actor_id"),
            request.session.get("context_actor_auth_version"),
        )
    )
    if context and context.mode == "admin_impersonation":
        AccessContextService(repo).end(context, actor.id if actor else context.actor_id)
    restore_access_session(request.session, actor)
    return {"ok": True, "user": public_user(actor), "csrf": csrf_token(request)}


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
    role: str | None = Query(None, pattern="^(adult|parent|child|teacher|admin)$"),
    status: str | None = Query(None, pattern="^(active|blocked)$"),
    actor: User = Depends(current_admin),
    db: AsyncSession = Depends(get_admin_db),
):
    def list_users(session):
        service = services(session)[0]
        return {
            "users": service.users(actor, q, limit, offset, role, status),
            "total": service.user_count(actor, q, role, status),
        }

    return await db.run_sync(list_users)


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
