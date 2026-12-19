"""Cookie-session helpers for temporary identity contexts."""

from collections.abc import MutableMapping

from app.core.entities import User


def restore_access_session(
    session: MutableMapping[str, object], actor: User | None
) -> None:
    for key in (
        "access_context_token",
        "context_mode",
        "context_actor_id",
        "context_actor_auth_version",
        "context_target_id",
        "context_profile_id",
        "context_reason",
    ):
        session.pop(key, None)
    if actor:
        session["user_id"] = actor.id
        session["auth_version"] = actor.auth_version
    else:
        session.clear()
