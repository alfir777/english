import re

from app.core.errors import InvalidInput


def child_fields(
    name: str, username: str, password: str, parent_confirmed: bool
) -> tuple[str, str]:
    name, username = name.strip(), username.strip().lower()
    if (
        not parent_confirmed
        or not name
        or not re.fullmatch(r"[a-z0-9_.-]{3,30}", username)
        or len(password) < 10
    ):
        raise InvalidInput("invalid_child_details")
    return name, username
