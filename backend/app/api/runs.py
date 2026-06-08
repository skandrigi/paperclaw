"""Run endpoints: create/list/get runs, fetch results, and read the ledger.

STUB PHASE: every endpoint returns hardcoded, schema-valid mock data. No business logic
(no strategies, agents, aggregation, risk, execution, persistence). The TODO markers below
flag the correctness invariants the next phase must honor.
"""

from datetime import date, datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter

from app.models.schemas import (
    AggregatedDecision,
    AgentOpinion,
    BacktestMetrics,
    BacktestResult,
    EquityPoint,
    Fill,
    LedgerEntry,
    PortfolioSnapshot,
    Position,
    RiskDecision,
    RunConfigCreate,
    RunCreated,
    RunDetail,
    RunSummary,
    TradeProposal,
)

router = APIRouter(tags=["runs"])

# Fixed mock values so the GET stubs return something self-consistent.
_MOCK_RUN_ID = UUID("3f7c1b2a-2e4d-4a9c-9b1e-1a2b3c4d5e6f")
_MOCK_SIM_DATE = date(2023, 6, 15)


@router.post("/runs", response_model=RunCreated, status_code=201)
def create_run(config: RunConfigCreate) -> RunCreated:
    # STUB: accept the config, assign an id, report queued. No run is actually started.
    #
    # TODO (later phase, idempotency): persisting this run and its ledger must enforce a
    # unique constraint on (run_id, sim_date, symbol) so re-running or retrying a decision
    # cycle never double-applies a fill.
    #
    # TODO (later phase, selective + cached agent calls): the backtest loop calls advisor
    # agents only on strategy-proposed candidates (not every symbol every day), and caches
    # responses by AgentOpinion.inputs_hash.
    return RunCreated(run_id=uuid4(), status="queued")


@router.get("/runs", response_model=list[RunSummary])
def list_runs() -> list[RunSummary]:
    # STUB: one mock run.
    return [
        RunSummary(run_id=_MOCK_RUN_ID, name="MA crossover demo", status="done"),
    ]


@router.get("/runs/{run_id}", response_model=RunDetail)
def get_run(run_id: UUID) -> RunDetail:
    # STUB: echo a fixed config back with a status.
    return RunDetail(
        id=run_id,
        status="done",
        name="MA crossover demo",
        mode="backtest",
        universe=["AAPL", "MSFT", "AMZN", "GOOGL", "META", "NVDA", "JPM", "JNJ", "V", "XOM"],
        start_date=date(2022, 1, 1),
        end_date=date(2023, 12, 31),
        starting_capital=100000,
        strategy={"type": "ma_crossover", "params": {"fast": 20, "slow": 50}},
        advisors_enabled=["chart", "news", "macro"],
        aggregator={"type": "weighted_vote", "weights": {"chart": 0.5, "news": 0.3, "macro": 0.2}},
        risk={"max_position_pct": 0.2, "max_drawdown_pct": 0.25, "long_only": True},
        cadence="daily",
    )


@router.get("/runs/{run_id}/result", response_model=BacktestResult)
def get_run_result(run_id: UUID) -> BacktestResult:
    # STUB: a tiny equity curve and plausible metrics.
    return BacktestResult(
        run_id=run_id,
        equity_curve=[
            EquityPoint(date=date(2022, 1, 3), equity=100000),
            EquityPoint(date=date(2022, 1, 4), equity=100420),
            EquityPoint(date=date(2022, 1, 5), equity=100185),
        ],
        metrics=BacktestMetrics(
            total_return=0.184,
            sharpe=1.21,
            max_drawdown=0.092,
            win_rate=0.56,
            num_trades=73,
        ),
        status="done",
    )


@router.get("/runs/{run_id}/ledger", response_model=list[LedgerEntry])
def get_run_ledger(
    run_id: UUID,
    date: date | None = None,
    symbol: str | None = None,
) -> list[LedgerEntry]:
    # STUB: a single mock ledger entry for one decision cycle. Query filters are accepted
    # but ignored in this phase.
    #
    # TODO (later phase, as-of discipline): every AgentOpinion in `opinions` must have been
    # produced from data dated no later than `sim_date`. The data layer enforces a hard
    # cutoff and a test must FAIL if an agent ever receives data after sim_date.
    proposal = TradeProposal(
        symbol="AAPL",
        side="buy",
        target_weight=0.1,
        source="strategy",
        reason="Fast MA crossed above slow MA.",
    )
    opinions = [
        AgentOpinion(
            agent="chart",
            symbol="AAPL",
            as_of_date=date if date else _MOCK_SIM_DATE,
            stance="buy",
            confidence=0.72,
            rationale="20-day MA crossed above 50-day MA on rising volume.",
            inputs_hash="sha256:9f2b-mock",
        ),
        AgentOpinion(
            agent="macro",
            symbol="AAPL",
            as_of_date=date if date else _MOCK_SIM_DATE,
            stance="hold",
            confidence=0.50,
            rationale="Rates steady; neutral backdrop.",
            inputs_hash="sha256:1c4d-mock",
        ),
    ]
    return [
        LedgerEntry(
            run_id=run_id,
            sim_date=date if date else _MOCK_SIM_DATE,
            symbol=symbol or "AAPL",
            strategy_signal=proposal,
            opinions=opinions,
            aggregated=AggregatedDecision(
                symbol="AAPL",
                side="buy",
                size=50,
                confidence=0.68,
                rationale="Strategy buy confirmed by chart; macro neutral.",
                strategy_signal=proposal,
                contributing_opinions=opinions,
            ),
            risk=RiskDecision(
                approved=True,
                vetoed=False,
                adjusted_size=50,
                reason="Within max_position_pct (20%).",
            ),
            fill=Fill(
                symbol="AAPL",
                side="buy",
                qty=50,
                price=187.42,
                slippage=0.05,
                commission=0,
                timestamp=datetime(2023, 6, 15, 20, 0, tzinfo=timezone.utc),
            ),
            portfolio=PortfolioSnapshot(
                cash=90631.0,
                equity=100250.5,
                positions={"AAPL": Position(qty=50, avg_price=187.42)},
            ),
        )
    ]
