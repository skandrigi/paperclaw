"""Idempotent ledger persistence (invariant #3).

One row per (run_id, sim_date, symbol), backed by a unique constraint. `write_ledger` inserts the
full contract LedgerEntry as JSON; a duplicate key is a no-op that returns False. `ledger_exists`
and `get_ledger_entry` let the cycle short-circuit BEFORE mutating the portfolio, so re-running a
cycle never double-applies a fill.
"""

from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import LedgerEntryRow
from app.models.schemas import LedgerEntry


def ledger_exists(session: Session, run_id: UUID, sim_date: date, symbol: str) -> bool:
    return _row(session, run_id, sim_date, symbol) is not None


def get_ledger_entry(session: Session, run_id: UUID, sim_date: date, symbol: str) -> LedgerEntry | None:
    row = _row(session, run_id, sim_date, symbol)
    return LedgerEntry.model_validate(row.payload) if row else None


def write_ledger(session: Session, entry: LedgerEntry) -> bool:
    """Insert `entry`. Returns True if newly written, False if the cycle was already recorded."""
    if ledger_exists(session, entry.run_id, entry.sim_date, entry.symbol):
        return False
    row = LedgerEntryRow(
        run_id=entry.run_id,
        sim_date=entry.sim_date,
        symbol=entry.symbol,
        payload=entry.model_dump(mode="json"),
    )
    session.add(row)
    try:
        session.commit()
    except IntegrityError:
        # Lost a race for the same key — treat as a no-op (the other writer won).
        session.rollback()
        return False
    return True


def _row(session: Session, run_id: UUID, sim_date: date, symbol: str) -> LedgerEntryRow | None:
    stmt = select(LedgerEntryRow).where(
        LedgerEntryRow.run_id == run_id,
        LedgerEntryRow.sim_date == sim_date,
        LedgerEntryRow.symbol == symbol,
    )
    return session.scalar(stmt)
