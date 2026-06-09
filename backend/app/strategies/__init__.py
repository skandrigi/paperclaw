"""Strategy registry.

One place that knows the concrete strategy classes. The API uses `strategy_infos()` for
GET /strategies; the runner uses `build_strategy()` to instantiate from a RunConfig.
"""

from __future__ import annotations

from app.models.schemas import StrategyConfig, StrategyInfo
from app.strategies.base import Strategy
from app.strategies.buy_hold import BuyHold
from app.strategies.ma_crossover import MaCrossover
from app.strategies.nl_spec import NlGeneratedStrategy
from app.strategies.rsi_reversion import RsiReversion

_REGISTRY: dict[str, type[Strategy]] = {
    MaCrossover.type: MaCrossover,
    RsiReversion.type: RsiReversion,
    BuyHold.type: BuyHold,
    NlGeneratedStrategy.type: NlGeneratedStrategy,
}


def build_strategy(config: StrategyConfig) -> Strategy:
    try:
        cls = _REGISTRY[config.type]
    except KeyError:  # pragma: no cover - guarded by the contract enum
        raise ValueError(f"unknown strategy type: {config.type}")
    return cls(config.params)


def strategy_infos() -> list[StrategyInfo]:
    """Pickable strategies for GET /strategies. nl_generated is excluded (listable=False): it's
    built from a generated spec via POST /strategies/generate, not chosen from this list."""
    return [
        StrategyInfo(
            type=cls.type,
            name=cls.name,
            description=cls.description,
            param_schema=cls.param_schema,
        )
        for cls in _REGISTRY.values()
        if cls.listable
    ]


__all__ = ["Strategy", "build_strategy", "strategy_infos"]
