"""Pydantic schemas that mirror /contract/openapi.yaml.

CONTRACT-FIRST: /contract/openapi.yaml is the single source of truth. These models must
match it field-for-field (names, enums, optionality). Do not change a field here without
first changing the contract — that is a deliberate, announced, cross-side event. See the
backend CLAUDE.md.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

# ----- shared enums (Literal types mirror the contract enums) -----

Mode = Literal["backtest"]
Cadence = Literal["daily"]
RunStatus = Literal["queued", "running", "done", "error"]
Agent = Literal["chart", "news", "macro"]
Stance = Literal["buy", "hold", "sell"]
Side = Literal["buy", "sell"]
DecisionSide = Literal["buy", "sell", "hold"]

# Declarative-strategy primitives (used by nl_generated specs; see app/strategies/nl_spec.py).
Indicator = Literal["sma", "ema", "rsi", "price", "volume"]
ConditionOperator = Literal["gt", "lt", "cross_above", "cross_below"]
CombineMode = Literal["all", "any"]


class _Strict(BaseModel):
    """Base for closed schemas (additionalProperties: false in the contract)."""

    model_config = ConfigDict(extra="forbid")


# ----- RunConfig and its nested configs -----


class StrategyConfig(_Strict):
    type: Literal["ma_crossover", "rsi_reversion", "buy_hold", "nl_generated"]
    # Strategy-specific params. For "nl_generated" this is a StrategySpec (validated by the
    # interpreter in app/strategies/nl_spec.py before it can run).
    params: dict[str, Any]


class AggregatorConfig(_Strict):
    type: Literal["weighted_vote", "pm_agent"]
    weights: dict[str, float] | None = None


class RiskConfig(_Strict):
    max_position_pct: float
    max_drawdown_pct: float
    long_only: bool


class RunConfigCreate(_Strict):
    name: str
    mode: Mode
    universe: list[str]
    start_date: date
    end_date: date
    starting_capital: float
    strategy: StrategyConfig
    advisors_enabled: list[Agent]
    aggregator: AggregatorConfig
    risk: RiskConfig
    cadence: Cadence


class RunConfig(RunConfigCreate):
    id: UUID


class RunDetail(RunConfig):
    status: RunStatus


class RunCreated(_Strict):
    run_id: UUID
    status: RunStatus


class RunSummary(_Strict):
    run_id: UUID
    name: str
    status: RunStatus


# ----- decision-cycle schemas -----


class AgentOpinion(_Strict):
    agent: Agent
    symbol: str
    as_of_date: date
    stance: Stance
    confidence: float = Field(ge=0, le=1)
    rationale: str
    # Hash of the exact inputs the agent saw. Supports caching + reproducibility and
    # anchors the as-of cutoff (no data dated after as_of_date).
    inputs_hash: str


class TradeProposal(_Strict):
    """A candidate trade emitted by the strategy, before advisors weigh in."""

    symbol: str
    side: Side
    target_weight: float
    source: Literal["strategy"] = "strategy"
    reason: str


class AggregatedDecision(_Strict):
    symbol: str
    side: DecisionSide
    size: float
    confidence: float
    rationale: str
    strategy_signal: TradeProposal | None
    contributing_opinions: list[AgentOpinion]


class RiskDecision(_Strict):
    approved: bool
    vetoed: bool
    adjusted_size: float
    reason: str


class Fill(_Strict):
    symbol: str
    side: Side
    qty: float
    price: float
    slippage: float
    commission: float
    timestamp: datetime


class Position(_Strict):
    qty: float
    avg_price: float


class PortfolioSnapshot(_Strict):
    cash: float
    equity: float
    positions: dict[str, Position]


class LedgerEntry(_Strict):
    """One record per decision cycle; the audit trail of the backtest."""

    run_id: UUID
    sim_date: date
    symbol: str
    strategy_signal: TradeProposal | None
    opinions: list[AgentOpinion]
    aggregated: AggregatedDecision
    risk: RiskDecision
    fill: Fill | None
    portfolio: PortfolioSnapshot


# ----- results -----


class EquityPoint(_Strict):
    date: date
    equity: float


class BacktestMetrics(_Strict):
    total_return: float
    sharpe: float
    max_drawdown: float
    win_rate: float
    num_trades: int


class BacktestResult(_Strict):
    run_id: UUID
    equity_curve: list[EquityPoint]
    metrics: BacktestMetrics
    status: RunStatus


class StrategyInfo(_Strict):
    type: str
    name: str
    description: str
    param_schema: dict[str, Any]


# ----- error envelope -----


class Error(_Strict):
    detail: str
