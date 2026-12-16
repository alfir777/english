from app.core.entities import User
from app.core.errors import Forbidden, Unauthenticated


def require_admin(user: User | None) -> User:
    if user is None:
        raise Unauthenticated("login_required")
    if user.role != "teacher" or not user.is_superuser or user.is_blocked:
        raise Forbidden("access_denied")
    return user
