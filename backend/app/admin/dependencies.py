from collections.abc import AsyncGenerator

from fastapi import Depends
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.auth.dependencies import current_user
from app.core.config import get_settings
from app.core.database import configure_sqlite_connection
from app.core.database_url import resolve_database_url
from app.core.entities import User

from .services import require_admin


def async_url(url: str) -> str:
    if url.startswith("sqlite://"):
        return url.replace("sqlite://", "sqlite+aiosqlite://", 1)
    if url.startswith("postgresql+psycopg://"):
        return url.replace("postgresql+psycopg://", "postgresql+psycopg_async://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg_async://", 1)
    raise ValueError("Unsupported database URL for async administration")


admin_engine = create_async_engine(
    async_url(resolve_database_url(get_settings().database_url)), pool_pre_ping=True
)
if admin_engine.url.get_backend_name() == "sqlite":
    event.listen(admin_engine.sync_engine, "connect", configure_sqlite_connection)
AdminSessionLocal = async_sessionmaker(admin_engine, expire_on_commit=False)


async def get_admin_db() -> AsyncGenerator[AsyncSession, None]:
    async with AdminSessionLocal() as session:
        yield session


def current_admin(user: User | None = Depends(current_user)) -> User:
    return require_admin(user)
