"""Buy-and-hold benchmark.

Equal-weights the universe on the first day it is asked and then holds — no further proposals.
The runner constructs one strategy instance per run and calls `propose` once per trading day in
order, so the first call is day one. Statefulness keeps advisors selective (they opine only on
the single initial allocation, not the whole universe every day).
"""

from __future__ import annotations

from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal
from app.strategies.base import Strategy


class BuyHold(Strategy):
    type = "buy_hold"
    name = "Buy and Hold"
    description = "Equal-weights the universe on day one and holds."
    param_schema = {"type": "object", "properties": {}}

    def __init__(self, params):
        super().__init__(params)
        self._allocated = False

    def propose(self, view: AsOfMarketView, universe: list[str]) -> list[TradeProposal]:
        if self._allocated or not universe:
            return []
        self._allocated = True
        weight = self._equal_weight(universe)
        return [
            TradeProposal(
                symbol=symbol,
                side="buy",
                target_weight=weight,
                reason="Initial equal-weight allocation (buy and hold).",
            )
            for symbol in universe
        ]
