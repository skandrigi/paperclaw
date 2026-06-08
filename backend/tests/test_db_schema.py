"""The Alembic migration builds the expected schema, including the idempotency constraint.

This exercises the real migration (not just metadata.create_all) against a throwaway SQLite
DB, so a broken or missing migration is caught here. The *behavioral* idempotency test (that a
duplicate cycle is a no-op) lands with the ledger in checkpoint 4 — here we assert the
unique constraint that backs it exists.
"""

import os

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect


def _upgrade_to_head(db_path) -> str:
    url = f"sqlite:///{db_path}"
    os.environ["ALEMBIC_DB_URL"] = url
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    return url


def test_migration_creates_all_tables(tmp_path):
    url = _upgrade_to_head(tmp_path / "schema.db")
    inspector = inspect(create_engine(url))
    tables = set(inspector.get_table_names())
    assert {"runs", "ledger_entries", "agent_response_cache"} <= tables


def test_ledger_has_run_date_symbol_unique_constraint(tmp_path):
    url = _upgrade_to_head(tmp_path / "schema.db")
    inspector = inspect(create_engine(url))
    constraints = inspector.get_unique_constraints("ledger_entries")
    by_cols = {tuple(c["column_names"]) for c in constraints}
    assert ("run_id", "sim_date", "symbol") in by_cols
