"""Request-scoped database adapter shared by feature modules."""

from collections.abc import Generator

from app.core.database import SessionLocal
from app.repositories import SqlAlchemyRepository


def get_repo() -> Generator[SqlAlchemyRepository, None, None]:
    with SessionLocal() as db:
        yield SqlAlchemyRepository(db)
