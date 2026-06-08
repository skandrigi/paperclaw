"""End-to-end runner over a 1-month, 3-symbol window — fully offline.

Uses a panel of crafted bars and a deterministic fake LLM (no Alpaca, no Ollama), so the whole
pipeline runs: as-of view -> strategy candidates -> cached advisors -> aggregate -> risk ->
execute -> ledger -> metrics. Also proves whole-run idempotency: re-running produces the same
ledger and the same equity curve (no double fills).
"""

from datetime import date, timedelta
from uuid import uuid4

from app.db.models import LedgerEntryRow, Run
from app.engine.runner import run_backtest
from app.data.panel import PanelMarketDataClient
from app.models.schemas import RunConfigCreate
from tests.fakes import make_bar

START = date(2023, 6, 1)
END = date(2023, 6, 30)
UNIVERSE = ["AAA", "BBB", "CCC"]
VALID = '{"stance": "buy", "confidence": 0.8, "rationale": "constructive"}'


class FakeLlm:
    def __init__(self):
        self.calls = 0

    def complete(self, system, user, schema):
        self.calls += 1
        return VALID


def _panel() -> PanelMarketDataClient:
    # ~2 months of daily bars so the as-of window has history; gentle uptrend.
    bars = {}
    for s, base in zip(UNIVERSE, (100.0, 50.0, 200.0)):
        series = []
        d = START - timedelta(days=40)
        price = base
        while d <= END + timedelta(days=2):
            series.append(make_bar(d, price))
            price *= 1.002
            d += timedelta(days=1)
        bars[s] = series
    return PanelMarketDataClient(bars=bars)


def _config(strategy_type="buy_hold", advisors=("chart",)) -> RunConfigCreate:
    return RunConfigCreate(
        name="offline 1-month",
        mode="backtest",
        universe=UNIVERSE,
        start_date=START,
        end_date=END,
        starting_capital=100_000,
        strategy={"type": strategy_type, "params": {}},
        advisors_enabled=list(advisors),
        aggregator={"type": "weighted_vote", "weights": {"chart": 1.0}},
        risk={"max_position_pct": 0.34, "max_drawdown_pct": 0.5, "long_only": True},
        cadence="daily",
    )


def _seed_run(session, config) -> Run:
    run = Run(id=uuid4(), name=config.name, status="running", config=config.model_dump(mode="json"))
    session.add(run)
    session.commit()
    return run


def test_runner_completes_and_produces_results(db_session):
    config = _config()
    run = _seed_run(db_session, config)
    llm = FakeLlm()

    result = run_backtest(
        db_session, run.id, config, market_client=_panel(), llm=llm, cache=None
    )

    assert result.status == "done"
    assert result.run_id == run.id
    assert len(result.equity_curve) >= 20  # ~one point per trading day in June
    # buy_hold enters all three names once.
    assert result.metrics.num_trades == 3
    rows = db_session.query(LedgerEntryRow).filter(LedgerEntryRow.run_id == run.id).all()
    assert len(rows) == 3
    # advisors ran only on the 3 candidates (selective), each once.
    assert llm.calls == 3
    # equity curve dates are sorted and within the window.
    dates = [p.date for p in result.equity_curve]
    assert dates == sorted(dates)
    assert all(START <= d <= END for d in dates)


def test_runner_is_idempotent_on_rerun(db_session):
    config = _config()
    run = _seed_run(db_session, config)

    first = run_backtest(db_session, run.id, config, market_client=_panel(), llm=FakeLlm(), cache=None)
    # Re-run the entire backtest against the same run_id.
    second_llm = FakeLlm()
    second = run_backtest(db_session, run.id, config, market_client=_panel(), llm=second_llm, cache=None)

    rows = db_session.query(LedgerEntryRow).filter(LedgerEntryRow.run_id == run.id).all()
    assert len(rows) == 3  # no duplicate cycles written
    assert second_llm.calls == 0  # every advisor opinion served from cache
    # Identical equity curve -> no double-applied fills on replay.
    assert [(p.date, round(p.equity, 4)) for p in first.equity_curve] == [
        (p.date, round(p.equity, 4)) for p in second.equity_curve
    ]
    assert first.metrics == second.metrics


def test_runner_with_ma_crossover_runs_clean(db_session):
    # A different strategy path should also complete without error.
    config = _config(strategy_type="ma_crossover")
    run = _seed_run(db_session, config)
    result = run_backtest(db_session, run.id, config, market_client=_panel(), llm=FakeLlm(), cache=None)
    assert result.status == "done"
    assert len(result.equity_curve) >= 20
