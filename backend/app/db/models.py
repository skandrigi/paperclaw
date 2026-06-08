"""ORM models for Paperclaw persistence.

Three tables:
  * runs                — a backtest run: its full config (the RunConfigCreate JSON), status,
                          and, once finished, its result (equity curve + metrics).
  * ledger_entries      — one row per decision cycle. UNIQUE(run_id, sim_date, symbol) is the
                          backbone of idempotency (invariant #3): re-running a cycle must not
                          double-apply a fill. The full contract LedgerEntry lives in `payload`.
  * agent_response_cache— one row per cached advisor opinion, keyed by inputs_hash (invariant
                          #4): a cache hit skips the LLM call, making re-runs free + reproducible.

The JSON columns store contract-shaped dicts verbatim, so the API can round-trip them back into
the pydantic response models without a lossy column-by-column mapping.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import JSON, Date, DateTime, ForeignKey, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Run(Base):
    __tablename__ = "runs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(256))
    status: Mapped[str] = mapped_column(String(16), default="queued", index=True)
    # Full RunConfigCreate as submitted (universe, dates, strategy, aggregator, risk, ...).
    config: Mapped[dict[str, Any]] = mapped_column(JSON)
    # BacktestResult-shaped dict (equity_curve + metrics), populated when the run finishes.
    result: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    ledger_entries: Mapped[list["LedgerEntryRow"]] = relationship(
        back_populates="run", cascade="all, delete-orphan"
    )


class LedgerEntryRow(Base):
    __tablename__ = "ledger_entries"
    __table_args__ = (
        UniqueConstraint("run_id", "sim_date", "symbol", name="uq_ledger_run_date_symbol"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    run_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("runs.id", ondelete="CASCADE"), index=True
    )
    sim_date: Mapped[date] = mapped_column(Date, index=True)
    symbol: Mapped[str] = mapped_column(String(32), index=True)
    # Full contract LedgerEntry for this cycle (strategy_signal, opinions, aggregated, risk,
    # fill, portfolio). Stored verbatim so the API can return it unchanged.
    payload: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    run: Mapped["Run"] = relationship(back_populates="ledger_entries")


class AgentResponseCache(Base):
    __tablename__ = "agent_response_cache"

    # inputs_hash = digest of (agent + symbol + as_of_date + the actual input data). Same inputs
    # -> same key -> cache hit -> no LLM call.
    inputs_hash: Mapped[str] = mapped_column(String(128), primary_key=True)
    agent: Mapped[str] = mapped_column(String(16), index=True)
    symbol: Mapped[str] = mapped_column(String(32), index=True)
    as_of_date: Mapped[date] = mapped_column(Date, index=True)
    # Full contract AgentOpinion dict.
    opinion: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
