"""GET /strategies — list available strategies and their parameter schemas.

STUB PHASE: returns hardcoded, schema-valid mock data. No business logic.
"""

from fastapi import APIRouter

from app.models.schemas import StrategyInfo

router = APIRouter(tags=["strategies"])


# The three v1 strategy types from the contract (StrategyConfig.type).
_STRATEGIES: list[StrategyInfo] = [
    StrategyInfo(
        type="ma_crossover",
        name="Moving Average Crossover",
        description="Buys when the fast moving average crosses above the slow one.",
        param_schema={
            "type": "object",
            "properties": {
                "fast": {"type": "integer", "default": 20},
                "slow": {"type": "integer", "default": 50},
            },
        },
    ),
    StrategyInfo(
        type="rsi_reversion",
        name="RSI Mean Reversion",
        description="Buys oversold names (low RSI) expecting a bounce.",
        param_schema={
            "type": "object",
            "properties": {
                "period": {"type": "integer", "default": 14},
                "oversold": {"type": "number", "default": 30},
                "overbought": {"type": "number", "default": 70},
            },
        },
    ),
    StrategyInfo(
        type="buy_hold",
        name="Buy and Hold",
        description="Equal-weights the universe on day one and holds.",
        param_schema={"type": "object", "properties": {}},
    ),
]


@router.get("/strategies", response_model=list[StrategyInfo])
def list_strategies() -> list[StrategyInfo]:
    return _STRATEGIES
