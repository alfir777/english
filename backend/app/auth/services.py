import re

from app.core.errors import InvalidInput


def registration_fields(
    email: str, name: str, password: str, role: str
) -> tuple[str, str]:
    email, name = email.strip().lower(), name.strip()
    if (
        role not in {"adult", "parent", "teacher"}
        or not name
        or len(password) < 10
        or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
    ):
        raise InvalidInput("invalid_registration")
    return email, name


def student_account_fields(
    name: str, username: str, password: str, email: str | None = None
) -> tuple[str, str, str | None]:
    name, username = name.strip(), username.strip().lower()
    email = email.strip().lower() if email is not None else None
    email = email or None
    if (
        not 1 <= len(name) <= 120
        or not re.fullmatch(r"[a-z0-9_.-]{3,30}", username)
        or len(password) < 10
        or (email is not None and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email))
    ):
        raise InvalidInput("invalid_student_account")
    return name, username, email
