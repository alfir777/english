"""Compatibility exports for CLI, tests, and existing integrations."""

from .core.database import DATABASE_URL, Base, SessionLocal, engine, get_db

__all__ = ["Base", "DATABASE_URL", "SessionLocal", "engine", "get_db"]
