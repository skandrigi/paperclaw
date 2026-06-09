"""Natural-language (declarative) strategy: spec model + deterministic interpreter.

SAFETY: the natural-language generator only FILLS the StrategySpec schema below; this module
INTERPRETS it. No model-generated code is ever compiled or executed, and no free-form
expression is evaluated. Every spec is validated against the allowed enums and value ranges
(here, by pydantic) before it can run.

The interpreter is pure and deterministic. It reads market data ONLY through the AsOfMarketView,
so an nl_generated strategy obeys the same as-of discipline as the predefined ones: on
simulation date D it can never see a bar dated after D (the view's guard hard-fails otherwise).
"""

from __future__ import annotations

from typing import ClassVar

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.data.as_of import AsOfMarketView
from app.data.types import Bar
from app.models.schemas import (
    CombineMode,
    ConditionOperator,
    Indicator,
    Side,
    StrategyConfig,
    TradeProposal,
)
from app.strategies.base import Strategy
from app.strategies.indicators import ema, rsi, sma

# Indicators that are computed over a lookback window and therefore require a period.
_NEEDS_PERIOD: frozenset[str] = frozenset({"sma", "ema", "rsi"})


class StrategyCondition(BaseModel):
    """One declarative predicate over an as-of indicator. Mirrors the contract schema."""

    model_config = ConfigDict(extra="forbid")

    indicator: Indicator
    period: int | None = Field(default=None, ge=1)
    operator: ConditionOperator
    threshold: float

    @model_validator(mode="after")
    def _check_period(self) -> StrategyCondition:
        needs = self.indicator in _NEEDS_PERIOD
        if needs and self.period is None:
            raise ValueError(f"indicator '{self.indicator}' requires a period")
        if not needs and self.period is not None:
            raise ValueError(f"indicator '{self.indicator}' does not take a period")
        return self


class StrategySpec(BaseModel):
    """A validated, declarative strategy. Mirrors the contract's StrategySpec."""

    model_config = ConfigDict(extra="forbid")

    conditions: list[StrategyCondition] = Field(min_length=1)
    combine: CombineMode
    side: Side
    target_weight: float = Field(ge=0, le=1)


def parse_spec(params: dict) -> StrategySpec:
    """Validate raw params into a StrategySpec (raises pydantic ValidationError if malformed).

    The single validation gate shared by the runner (via NlGeneratedStrategy) and the generator
    endpoint — nothing runs an unvalidated spec.
    """
    return StrategySpec.model_validate(params)


# ----- pure indicator evaluation -----


def _indicator_value(cond: StrategyCondition, bars: list[Bar], offset: int) -> float | None:
    """Value of the condition's indicator as of `offset` bars before the latest (0 = latest).

    Returns None when there isn't enough history to compute it — the caller treats that as
    "condition not met" so early-window bars never produce a spurious signal.
    """
    series = bars if offset == 0 else bars[: len(bars) - offset]
    if not series:
        return None
    closes = [b.close for b in series]
    ind = cond.indicator
    if ind == "price":
        return closes[-1]
    if ind == "volume":
        return series[-1].volume
    p = cond.period  # present for sma/ema/rsi (enforced by StrategyCondition)
    assert p is not None
    if ind == "sma":
        return sma(closes[-p:]) if len(closes) >= p else None
    if ind == "ema":
        return ema(closes[-p:], p) if len(closes) >= p else None
    if ind == "rsi":
        return rsi(closes, p) if len(closes) >= p + 1 else None
    return None  # pragma: no cover - enum-guarded


def _eval_condition(cond: StrategyCondition, bars: list[Bar]) -> bool:
    cur = _indicator_value(cond, bars, 0)
    if cur is None:
        return False
    op = cond.operator
    if op == "gt":
        return cur > cond.threshold
    if op == "lt":
        return cur < cond.threshold
    # cross_above / cross_below compare the prior bar's value to this one for an edge.
    prev = _indicator_value(cond, bars, 1)
    if prev is None:
        return False
    if op == "cross_above":
        return prev <= cond.threshold and cur > cond.threshold
    return prev >= cond.threshold and cur < cond.threshold  # cross_below


def _describe(cond: StrategyCondition) -> str:
    head = cond.indicator if cond.period is None else f"{cond.indicator}({cond.period})"
    return f"{head} {cond.operator} {cond.threshold:g}"


class NlGeneratedStrategy(Strategy):
    """Interprets a declarative StrategySpec into trade proposals — deterministically."""

    type = "nl_generated"
    name = "Natural-language strategy"
    description = (
        "Runs a declarative spec generated from a plain-English description. The engine "
        "interprets the spec deterministically; no model-generated code is executed."
    )
    param_schema: ClassVar[dict] = {
        "type": "object",
        "description": "A declarative StrategySpec (produced by POST /strategies/generate).",
    }
    listable = False  # reached via the generate endpoint, not the picker list

    def __init__(self, params: dict):
        super().__init__(params)
        self.spec = parse_spec(params)  # validates before anything can run
        max_period = max([c.period for c in self.spec.conditions if c.period] or [1])
        # Generous, fixed lookback so the largest indicator (and the prior bar for crosses) has
        # enough history; fixed => deterministic.
        self._lookback = max_period * 3 + 2
        joiner = "all of" if self.spec.combine == "all" else "any of"
        conds = ", ".join(_describe(c) for c in self.spec.conditions)
        self._reason = f"Declarative spec: {joiner} [{conds}] -> {self.spec.side}."

    def propose(self, view: AsOfMarketView, universe: list[str]) -> list[TradeProposal]:
        proposals: list[TradeProposal] = []
        for symbol in universe:
            bars = view.daily_bars(symbol, lookback=self._lookback)  # as-of guarded
            if not bars:
                continue
            results = [_eval_condition(c, bars) for c in self.spec.conditions]
            matched = all(results) if self.spec.combine == "all" else any(results)
            if not matched:
                continue
            target_weight = self.spec.target_weight if self.spec.side == "buy" else 0.0
            proposals.append(
                TradeProposal(
                    symbol=symbol,
                    side=self.spec.side,
                    target_weight=target_weight,
                    reason=self._reason,
                )
            )
        return proposals


def build_from_config(config: StrategyConfig) -> NlGeneratedStrategy:
    """Convenience for callers that already hold a StrategyConfig."""
    return NlGeneratedStrategy(config.params)
