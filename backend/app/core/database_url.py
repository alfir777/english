"""Resolve local SQLite URLs consistently for the API and migrations."""

from pathlib import Path

from sqlalchemy.engine import make_url

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def resolve_database_url(value: str) -> str:
    url = make_url(value)
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return value
    if url.query.get("uri") == "true":
        return value
    path = Path(url.database)
    if path.is_absolute():
        return value
    return url.set(database=str((PROJECT_ROOT / path).resolve())).render_as_string(
        hide_password=False
    )


def sqlite_database_path(value: str) -> Path | None:
    url = make_url(resolve_database_url(value))
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return None
    if url.query.get("uri") == "true":
        return None
    return Path(url.database)
