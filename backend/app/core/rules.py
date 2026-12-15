import re

from .entities import User
from .errors import Forbidden, InvalidInput, Unauthenticated


def require_role(user: User | None, *allowed: str) -> User:
    if user is None:
        raise Unauthenticated("login_required")
    if user.role not in allowed:
        raise Forbidden("access_denied")
    return user


def normalize_answer(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip()).casefold()


def validate_exercise(
    kind: str, prompt: str, options: list[str], answer: str
) -> list[str]:
    cleaned = [option.strip() for option in options if option.strip()]
    if (
        kind not in {"choice", "text"}
        or not prompt.strip()
        or not answer.strip()
        or (kind == "choice" and (len(cleaned) < 2 or answer.strip() not in cleaned))
    ):
        raise InvalidInput("invalid_exercise")
    return cleaned if kind == "choice" else []


def validate_lesson_fields(fields: dict[str, object]) -> bool:
    return all(
        str(fields.get(key, "")).strip()
        for key in (
            "title",
            "objective",
            "theory",
            "adult_examples",
            "child_examples",
        )
    )
