"""Alembic environment.

The DB URL and target metadata come from the app itself, not alembic.ini: the URL is read
from app.core.config (normalized to the psycopg driver) and the metadata is Base.metadata, so
migrations always track the ORM models. An env var ALEMBIC_DB_URL can override the URL (used by
tests to point at a temporary SQLite file)."""

import os
from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context
from app.db.base import Base
from app.db.session import normalize_db_url
from app.core.config import settings

# Import models so they register on Base.metadata.
from app.db import models  # noqa: F401

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

_db_url = normalize_db_url(os.environ.get("ALEMBIC_DB_URL", settings.database_url))
config.set_main_option("sqlalchemy.url", _db_url)


def run_migrations_offline() -> None:
    context.configure(
        url=_db_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
