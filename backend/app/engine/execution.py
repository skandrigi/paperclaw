"""Simulated execution.

No-lookahead (invariant #2): the signal is computed from simulation date D's close, but the
fill happens at the NEXT trading day's open — `reference_price` is that next open, and
`timestamp` is that next-open datetime. A slippage assumption moves the fill against us (buys
pay up, sells give up); commission is modelled but zero by default. The portfolio is mutated
in place.
"""

from __future__ import annotations

from datetime import datetime

from app.engine.portfolio import Portfolio
from app.models.schemas import AggregatedDecision, Fill, RiskDecision

# Slippage as a fraction of the reference price (5 bps). Buys fill higher, sells fill lower.
_SLIPPAGE_PCT = 0.0005
_COMMISSION = 0.0


def execute(
    decision: AggregatedDecision,
    risk: RiskDecision,
    *,
    reference_price: float,
    timestamp: datetime,
    portfolio: Portfolio,
) -> Fill | None:
    """Fill `risk.adjusted_size` shares of `decision.side` at next open; return the Fill or None."""
    if not risk.approved or risk.adjusted_size <= 0 or decision.side == "hold":
        return None

    qty = risk.adjusted_size
    side = decision.side  # buy or sell (hold handled above)
    slip_per_share = reference_price * _SLIPPAGE_PCT

    if side == "buy":
        fill_price = reference_price + slip_per_share
        portfolio.apply_buy(decision.symbol, qty=qty, price=fill_price, commission=_COMMISSION)
    else:  # sell
        fill_price = reference_price - slip_per_share
        portfolio.apply_sell(decision.symbol, qty=qty, price=fill_price, commission=_COMMISSION)

    return Fill(
        symbol=decision.symbol,
        side=side,
        qty=qty,
        price=round(fill_price, 6),
        slippage=round(slip_per_share, 6),
        commission=_COMMISSION,
        timestamp=timestamp,
    )
