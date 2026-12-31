from pathlib import Path

from sqlalchemy.engine import make_url

from app.core.database_url import (
    PROJECT_ROOT,
    resolve_database_url,
    sqlite_database_path,
)


def test_relative_sqlite_path_is_based_on_project_root(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    url = resolve_database_url("sqlite:///./data/english.db")
    assert Path(make_url(url).database) == PROJECT_ROOT / "data" / "english.db"
    assert sqlite_database_path(url) == PROJECT_ROOT / "data" / "english.db"


def test_absolute_and_in_memory_sqlite_urls_are_preserved(tmp_path):
    absolute = f"sqlite:///{tmp_path / 'english.db'}"
    assert resolve_database_url(absolute) == absolute
    assert resolve_database_url("sqlite:///:memory:") == "sqlite:///:memory:"
    assert sqlite_database_path("sqlite:///:memory:") is None
