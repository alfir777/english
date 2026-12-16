from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.core.serializers import public_user
from app.families.dependencies import get_family
from app.families.schemas import ChildBody, ChildPasswordBody
from app.families.use_cases import FamilyService
from app.http import localized_response

router = APIRouter()


@router.get("/parent")
def parent_dashboard(
    family: FamilyService = Depends(get_family),
    user: User | None = Depends(current_user),
):
    return family.children(user)


@router.post("/children")
def create_child(
    request: Request,
    body: ChildBody,
    family: FamilyService = Depends(get_family),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    child = family.create_child(
        user,
        name=body.name,
        username=body.username,
        password=body.password,
        parent_confirmed=body.parent_confirmed,
    )
    return localized_response(request, "child_created", {"child": public_user(child)})


@router.patch("/children/{child_id}/password")
def reset_child_password(
    request: Request,
    child_id: int,
    body: ChildPasswordBody,
    family: FamilyService = Depends(get_family),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    family.change_child_password(user, child_id, body.password)
    return localized_response(request, "child_password_changed")
