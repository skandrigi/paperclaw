"""Strategy interface.

A strategy reads an AsOfMarketView (as of simulation date D) and a universe, and returns the
candidate trades it wants to make *today* — and only those. Emitting a proposal only on an
actual signal (a crossover, a threshold breach, the initial allocation) is what keeps the
advisor agents selective: they opine only on strategy-proposed candidates.

Each concrete strategy declares its contract metadata (type/name/description/param_schema) as
class attributes so the registry can surface them via GET /strategies without duplication.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, ClassVar

from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal


class Strategy(ABC):
    type: ClassVar[str]
    name: ClassVar[str]
    description: ClassVar[str]
    param_schema: ClassVar[dict[str, Any]]
    # Whether GET /strategies surfaces this as a user-pickable strategy. nl_generated is built
    # from a generated spec (POST /strategies/generate), not chosen from the list, so it is False.
    listable: ClassVar[bool] = True

    def __init__(self, params: dict[str, Any]):
        self.params = params

    @abstractmethod
    def propose(self, view: AsOfMarketView, universe: list[str]) -> list[TradeProposal]:
        """Candidate trades for simulation date `view.cutoff_date`."""

    @staticmethod
    def _equal_weight(universe: list[str]) -> float:
        return 1.0 / len(universe) if universe else 0.0
