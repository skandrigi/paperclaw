"""SQLAlchemy declarative base. All ORM models inherit from `Base`, and Alembic reads
`Base.metadata` to autogenerate / target migrations."""

from __future__ import annotations

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
