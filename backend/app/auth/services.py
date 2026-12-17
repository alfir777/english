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
