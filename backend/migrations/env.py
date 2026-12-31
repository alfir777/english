from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool
from sqlalchemy.exc import OperationalError

import app.admin.models  # noqa: F401
import app.auth.models  # noqa: F401
import app.files.models  # noqa: F401
import app.learning.models  # noqa: F401
import app.notifications.models  # noqa: F401
import app.reports.models  # noqa: F401
import app.teaching.models  # noqa: F401
from app.core.config import get_settings
from app.core.database import Base
from app.core.database_url import resolve_database_url, sqlite_database_path

config = context.config
if config.config_file_name and config.get_section(config.config_ini_section, {}).get("loggers"):
    fileConfig(config.config_file_name)
database_url = resolve_database_url(get_settings().database_url)
config.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
target_metadata = Base.metadata


def run_migrations_offline():
    context.configure(url=config.get_main_option("sqlalchemy.url"), target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    path = sqlite_database_path(database_url)
    try:
        if path is not None:
            path.parent.mkdir(parents=True, exist_ok=True)
        connectable = engine_from_config(config.get_section(config.config_ini_section), prefix="sqlalchemy.", poolclass=pool.NullPool)
        connection = connectable.connect()
    except (OSError, OperationalError) as exc:
        if path is None:
            raise
        raise RuntimeError(f"Cannot access SQLite database at {path}: {exc}") from exc
    with connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
