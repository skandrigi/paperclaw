"""RSI mean reversion.

Buys oversold names (RSI below the oversold threshold) expecting a bounce, and exits overbought
names (RSI above the overbought threshold). Symbols in the neutral band produce no proposal.
"""

from __future__ import annotations

from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal
from app.strategies.base import Strategy
from app.strategies.indicators import rsi


class RsiReversion(Strategy):
    type = "rsi_reversion"
    name = "RSI Mean Reversion"
    description = "Buys oversold names (low RSI) expecting a bounce; exits overbought names (high RSI)."
    param_schema = {
        "type": "object",
        "properties": {
            "period": {"type": "integer", "default": 14},
            "oversold": {"type": "number", "default": 30},
            "overbought": {"type": "number", "default": 70},
        },
    }

    def __init__(self, params):
        super().__init__(params)
        self.period = int(params.get("period", 14))
        self.oversold = float(params.get("oversold", 30))
        self.overbought = float(params.get("overbought", 70))

    def propose(self, view: AsOfMarketView, universe: list[str]) -> list[TradeProposal]:
        weight = self._equal_weight(universe)
        proposals: list[TradeProposal] = []
        for symbol in universe:
            bars = view.daily_bars(symbol, lookback=self.period * 3 + 1)
            closes = [b.close for b in bars]
            if len(closes) < self.period + 1:
                continue
            value = rsi(closes, self.period)
            if value < self.oversold:
                proposals.append(
                    TradeProposal(
                        symbol=symbol,
                        side="buy",
                        target_weight=weight,
                        reason=f"RSI({self.period})={value:.1f} below oversold {self.oversold:g}.",
                    )
                )
            elif value > self.overbought:
                proposals.append(
                    TradeProposal(
                        symbol=symbol,
                        side="sell",
                        target_weight=0.0,
                        reason=f"RSI({self.period})={value:.1f} above overbought {self.overbought:g}.",
                    )
                )
        return proposals
