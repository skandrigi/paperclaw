"""Aggregator: combine the strategy signal with advisor opinions into a final decision.

weighted_vote (v1 default) is fully deterministic: it scores buy=+1 / hold=0 / sell=-1, weights
each opinion by its configured weight times its confidence, includes the strategy as a fixed-
weight vote, and reads the sign of the weighted average (with a small dead-band -> hold). Size is
the SHARE DELTA needed to reach the strategy's target weight at the reference price.

pm_agent is a clean seam for a later phase (a local-model portfolio manager); it is intentionally
not implemented in v1.
"""

from __future__ import annotations

from app.models.schemas import (
    AggregatedDecision,
    AggregatorConfig,
    AgentOpinion,
    DecisionSide,
    TradeProposal,
)

# The strategy's own vote weight, relative to advisor weights.
_STRATEGY_WEIGHT = 1.0
# Default advisor weight when the config omits one.
_DEFAULT_ADVISOR_WEIGHT = 1.0
# |score| below this resolves to hold (genuine disagreement / no edge).
_DEADBAND = 0.05

_STANCE_VALUE = {"buy": 1.0, "hold": 0.0, "sell": -1.0}


def aggregate(
    config: AggregatorConfig,
    strategy_signal: TradeProposal,
    opinions: list[AgentOpinion],
    *,
    equity: float,
    price: float,
    current_qty: float,
) -> AggregatedDecision:
    if config.type == "weighted_vote":
        return _weighted_vote(
            config, strategy_signal, opinions, equity=equity, price=price, current_qty=current_qty
        )
    if config.type == "pm_agent":  # pragma: no cover - later-phase seam
        raise NotImplementedError(
            "pm_agent aggregator is a later-phase seam (local-model PM); v1 uses weighted_vote."
        )
    raise ValueError(f"unknown aggregator type: {config.type}")  # pragma: no cover


def _weighted_vote(
    config: AggregatorConfig,
    strategy_signal: TradeProposal,
    opinions: list[AgentOpinion],
    *,
    equity: float,
    price: float,
    current_qty: float,
) -> AggregatedDecision:
    weights = config.weights or {}

    numer = _STANCE_VALUE[strategy_signal.side] * _STRATEGY_WEIGHT
    denom = _STRATEGY_WEIGHT
    for op in opinions:
        w = weights.get(op.agent, _DEFAULT_ADVISOR_WEIGHT) * op.confidence
        numer += _STANCE_VALUE[op.stance] * w
        denom += w

    score = numer / denom if denom else 0.0

    side: DecisionSide
    if score > _DEADBAND:
        side = "buy"
    elif score < -_DEADBAND:
        side = "sell"
    else:
        side = "hold"

    size = _target_delta(side, strategy_signal, equity=equity, price=price, current_qty=current_qty)

    return AggregatedDecision(
        symbol=strategy_signal.symbol,
        side=side,
        size=size,
        confidence=round(min(abs(score), 1.0), 6),
        rationale=_rationale(side, strategy_signal, opinions, score),
        strategy_signal=strategy_signal,
        contributing_opinions=opinions,
    )


def _target_delta(
    side: DecisionSide, signal: TradeProposal, *, equity: float, price: float, current_qty: float
) -> float:
    """Whole-share trade size to move toward the strategy's target weight."""
    if side == "buy" and price > 0:
        desired = int(signal.target_weight * equity / price)
        return float(max(desired - current_qty, 0))
    if side == "sell":
        # Long-only exit: sell the whole current position.
        return float(max(current_qty, 0))
    return 0.0


def _rationale(side, signal, opinions, score) -> str:
    confirms = [o.agent for o in opinions if o.stance == signal.side]
    against = [o.agent for o in opinions if o.stance not in (signal.side, "hold")]
    parts = [f"Strategy {signal.side} (score={score:+.2f}) -> {side}."]
    if confirms:
        parts.append(f"Confirmed by: {', '.join(confirms)}.")
    if against:
        parts.append(f"Opposed by: {', '.join(against)}.")
    return " ".join(parts)
