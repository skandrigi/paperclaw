"""Moving-average crossover.

Buys a symbol on a golden cross (fast MA crosses above slow MA between D-1 and D) and exits on
a death cross. Only the crossover *event* day produces a proposal — steady-state days are silent.
"""

from __future__ import annotations

from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal
from app.strategies.base import Strategy
from app.strategies.indicators import sma


class MaCrossover(Strategy):
    type = "ma_crossover"
    name = "Moving Average Crossover"
    description = "Buys when the fast moving average crosses above the slow one; exits on the reverse."
    param_schema = {
        "type": "object",
        "properties": {
            "fast": {"type": "integer", "default": 20},
            "slow": {"type": "integer", "default": 50},
        },
    }

    def __init__(self, params):
        super().__init__(params)
        self.fast = int(params.get("fast", 20))
        self.slow = int(params.get("slow", 50))

    def propose(self, view: AsOfMarketView, universe: list[str]) -> list[TradeProposal]:
        weight = self._equal_weight(universe)
        proposals: list[TradeProposal] = []
        for symbol in universe:
            bars = view.daily_bars(symbol, lookback=self.slow + 1)
            closes = [b.close for b in bars]
            if len(closes) < self.slow + 1:
                continue  # not enough history to know yesterday's relationship
            fast_now, slow_now = sma(closes[-self.fast :]), sma(closes[-self.slow :])
            fast_prev, slow_prev = sma(closes[-self.fast - 1 : -1]), sma(closes[-self.slow - 1 : -1])

            if fast_prev <= slow_prev and fast_now > slow_now:
                proposals.append(
                    TradeProposal(
                        symbol=symbol,
                        side="buy",
                        target_weight=weight,
                        reason=f"Fast MA({self.fast}) crossed above slow MA({self.slow}).",
                    )
                )
            elif fast_prev >= slow_prev and fast_now < slow_now:
                proposals.append(
                    TradeProposal(
                        symbol=symbol,
                        side="sell",
                        target_weight=0.0,
                        reason=f"Fast MA({self.fast}) crossed below slow MA({self.slow}).",
                    )
                )
        return proposals
