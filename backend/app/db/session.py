"""Engine + session factory.

The DB URL comes from config and may be either Postgres or SQLite:
  - "postgresql://..." is normalized to psycopg v3 ("postgresql+psycopg://"), the installed
    driver (used in Docker/production).
  - "sqlite:///..." is used for local development; it gets check_same_thread=False so the
    background backtest thread can share the connection SQLite would otherwise pin to one
    thread. Postgres needs no such arg.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings


def normalize_db_url(url: str) -> str:
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def make_engine(url: str | None = None) -> Engine:
    resolved = normalize_db_url(url or settings.database_url)
    connect_args: dict[str, Any] = {}
    if resolved.startswith("sqlite"):
        # The backtest runs on a background thread (see app/api/runs.py); SQLite forbids
        # cross-thread use of a connection by default, so relax that check.
        connect_args["check_same_thread"] = False
    return create_engine(resolved, future=True, connect_args=connect_args)


engine: Engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_session() -> Session:
    return SessionLocal()


def get_db() -> Iterator[Session]:
    """FastAPI dependency: yields a session and always closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
