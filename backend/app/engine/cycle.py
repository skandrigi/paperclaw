"""One decision cycle for a single candidate on a single simulation date.

Order matters for idempotency (invariant #3): we check the ledger FIRST and bail out before
touching the portfolio if this (run_id, sim_date, symbol) was already recorded — so re-running
a cycle is a true no-op, not a second fill. Otherwise:

    aggregate -> risk-gate -> execute (fill at next open) -> snapshot -> write ledger

The runner calls this once per strategy-proposed candidate per day.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.engine.aggregator import aggregate
from app.engine.execution import execute
from app.engine.ledger import get_ledger_entry, ledger_exists, write_ledger
from app.engine.portfolio import Portfolio
from app.engine.risk_manager import assess_risk
from app.models.schemas import (
    AggregatorConfig,
    AgentOpinion,
    LedgerEntry,
    RiskConfig,
    TradeProposal,
)


@dataclass
class CycleResult:
    entry: LedgerEntry
    written: bool  # False when this cycle was already recorded (re-run no-op)


def run_cycle(
    session: Session,
    *,
    run_id: UUID,
    sim_date: date,
    candidate: TradeProposal,
    opinions: list[AgentOpinion],
    portfolio: Portfolio,
    risk: RiskConfig,
    aggregator: AggregatorConfig,
    fill_price: float,
    fill_timestamp: datetime,
    peak_equity: float,
    mark_prices: dict[str, float],
) -> CycleResult:
    # Idempotency short-circuit: never mutate the portfolio twice for the same cycle.
    if ledger_exists(session, run_id, sim_date, candidate.symbol):
        existing = get_ledger_entry(session, run_id, sim_date, candidate.symbol)
        return CycleResult(entry=existing, written=False)

    pre_equity = portfolio.equity(mark_prices)
    current_qty = portfolio.qty(candidate.symbol)

    decision = aggregate(
        aggregator, candidate, opinions,
        equity=pre_equity, price=fill_price, current_qty=current_qty,
    )
    risk_decision = assess_risk(
        decision, risk,
        equity=pre_equity, price=fill_price, current_qty=current_qty, peak_equity=peak_equity,
    )
    fill = execute(
        decision, risk_decision,
        reference_price=fill_price, timestamp=fill_timestamp, portfolio=portfolio,
    )

    entry = LedgerEntry(
        run_id=run_id,
        sim_date=sim_date,
        symbol=candidate.symbol,
        strategy_signal=candidate,
        opinions=opinions,
        aggregated=decision,
        risk=risk_decision,
        fill=fill,
        portfolio=portfolio.snapshot(mark_prices),
    )
    written = write_ledger(session, entry)
    return CycleResult(entry=entry, written=written)
