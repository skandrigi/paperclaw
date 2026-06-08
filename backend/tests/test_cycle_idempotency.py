"""A single full decision cycle, and the idempotency guarantee (invariant #3).

Running the same (run_id, sim_date, symbol) cycle twice must write exactly one ledger row and
must NOT mutate the portfolio a second time — re-running is a no-op."""

from datetime import date, datetime, timezone
from uuid import uuid4

from app.db.models import LedgerEntryRow, Run
from app.engine.cycle import run_cycle
from app.engine.portfolio import Portfolio
from app.models.schemas import (
    AggregatorConfig,
    AgentOpinion,
    RiskConfig,
    TradeProposal,
)

SIM_DATE = date(2023, 6, 15)
FILL_TS = datetime(2023, 6, 16, 13, 30, tzinfo=timezone.utc)  # next trading day's open


def _seed_run(session) -> Run:
    run = Run(id=uuid4(), name="cycle test", status="running", config={})
    session.add(run)
    session.commit()
    return run


def _opinions() -> list[AgentOpinion]:
    return [
        AgentOpinion(agent="chart", symbol="AAA", as_of_date=SIM_DATE, stance="buy",
                     confidence=0.8, rationale="up", inputs_hash="sha256:c"),
        AgentOpinion(agent="macro", symbol="AAA", as_of_date=SIM_DATE, stance="hold",
                     confidence=0.5, rationale="neutral", inputs_hash="sha256:m"),
    ]


def _run_once(session, run_id, portfolio):
    return run_cycle(
        session,
        run_id=run_id,
        sim_date=SIM_DATE,
        candidate=TradeProposal(symbol="AAA", side="buy", target_weight=0.5, reason="buy"),
        opinions=_opinions(),
        portfolio=portfolio,
        risk=RiskConfig(max_position_pct=0.2, max_drawdown_pct=0.25, long_only=True),
        aggregator=AggregatorConfig(type="weighted_vote", weights={"chart": 0.6, "macro": 0.4}),
        fill_price=100.0,
        fill_timestamp=FILL_TS,
        peak_equity=100_000.0,
        mark_prices={"AAA": 100.0},
    )


def test_single_cycle_writes_ledger_and_updates_portfolio(db_session):
    run = _seed_run(db_session)
    pf = Portfolio(cash=100_000.0)

    result = _run_once(db_session, run.id, pf)

    assert result.written is True
    entry = result.entry
    assert entry.run_id == run.id
    assert entry.sim_date == SIM_DATE
    assert entry.symbol == "AAA"
    assert entry.fill is not None
    # 0.2 cap * 100k / 100 = 200 shares
    assert entry.fill.qty == 200
    assert entry.risk.adjusted_size == 200

    # Exactly one ledger row persisted.
    rows = db_session.query(LedgerEntryRow).all()
    assert len(rows) == 1

    # Portfolio mutated once.
    assert pf.positions["AAA"].qty == 200
    cash_after = pf.cash
    assert cash_after < 100_000.0
    # Snapshot in the ledger reflects the post-trade portfolio.
    assert entry.portfolio.positions["AAA"].qty == 200


def test_rerunning_same_cycle_is_a_noop(db_session):
    run = _seed_run(db_session)
    pf = Portfolio(cash=100_000.0)

    first = _run_once(db_session, run.id, pf)
    cash_after_first = pf.cash
    qty_after_first = pf.positions["AAA"].qty

    second = _run_once(db_session, run.id, pf)

    # Second run is recognized as already-done: not written, portfolio untouched.
    assert first.written is True
    assert second.written is False
    assert pf.cash == cash_after_first
    assert pf.positions["AAA"].qty == qty_after_first

    # Still exactly one ledger row.
    rows = db_session.query(LedgerEntryRow).all()
    assert len(rows) == 1

    # The returned entry on the no-op matches what was stored.
    assert second.entry.symbol == "AAA"
    assert second.entry.fill is not None and second.entry.fill.qty == 200
