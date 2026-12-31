from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings
from .database_url import resolve_database_url


class Base(DeclarativeBase):
    pass


DATABASE_URL = resolve_database_url(get_settings().database_url)
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
    if DATABASE_URL.startswith("sqlite")
    else {},
    pool_pre_ping=True,
)


def configure_sqlite_connection(dbapi_connection, _connection_record) -> None:
    """Allow the sync API and async administration to share a local SQLite DB."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


if engine.url.get_backend_name() == "sqlite":
    event.listen(engine, "connect", configure_sqlite_connection)

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session
