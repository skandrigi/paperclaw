"""Deterministic risk gate.

Enforces three rules, in order:
  1. long_only      — reject any sell that isn't backed by an existing long (no shorts).
  2. drawdown halt  — if the current drawdown from the equity peak breaches max_drawdown_pct,
                      block new buys; still allow sells so positions can be flattened.
  3. max_position_pct — cap a buy so the resulting position value stays within the limit.

Returns a RiskDecision: approved (trade allowed, possibly resized), vetoed (blocked), the final
adjusted_size, and a human-readable reason.
"""

from __future__ import annotations

from app.models.schemas import AggregatedDecision, RiskConfig, RiskDecision


def assess_risk(
    decision: AggregatedDecision,
    risk: RiskConfig,
    *,
    equity: float,
    price: float,
    current_qty: float,
    peak_equity: float,
) -> RiskDecision:
    # 1. long-only: a sell with no covering long is an attempted short -> veto (and record it).
    if decision.side == "sell" and risk.long_only and current_qty <= 0:
        return RiskDecision(
            approved=False, vetoed=True, adjusted_size=0.0,
            reason="Vetoed: long_only forbids opening a short.",
        )

    if decision.side == "hold" or decision.size <= 0:
        return RiskDecision(approved=False, vetoed=False, adjusted_size=0.0, reason="No trade.")

    # 2. drawdown halt.
    drawdown = 1.0 - (equity / peak_equity) if peak_equity > 0 else 0.0
    if drawdown >= risk.max_drawdown_pct:
        if decision.side == "buy":
            return RiskDecision(
                approved=False, vetoed=True, adjusted_size=0.0,
                reason=f"Vetoed: drawdown {drawdown:.1%} breached max_drawdown_pct "
                       f"{risk.max_drawdown_pct:.1%}; new buys halted.",
            )
        # sells are allowed through, to flatten.

    # 3. position cap (buys only).
    if decision.side == "buy" and price > 0:
        max_shares = int(risk.max_position_pct * equity / price)
        allowed = max(max_shares - current_qty, 0)
        adjusted = min(decision.size, allowed)
        if adjusted <= 0:
            return RiskDecision(
                approved=False, vetoed=True, adjusted_size=0.0,
                reason=f"Vetoed: position already at max_position_pct "
                       f"({risk.max_position_pct:.0%}).",
            )
        reason = (
            f"Capped to max_position_pct ({risk.max_position_pct:.0%})."
            if adjusted < decision.size
            else "Approved within limits."
        )
        return RiskDecision(approved=True, vetoed=False, adjusted_size=float(adjusted), reason=reason)

    # sells (covered) pass through at full size.
    return RiskDecision(
        approved=True, vetoed=False, adjusted_size=float(decision.size), reason="Approved (exit)."
    )
