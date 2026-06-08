"""GET /strategies — list available strategies and their parameter schemas.

Backed by the strategy registry (app/strategies), so the type/name/description/param_schema
reported here are the real ones the runner instantiates.
"""

from fastapi import APIRouter

from app.models.schemas import StrategyInfo
from app.strategies import strategy_infos

router = APIRouter(tags=["strategies"])


@router.get("/strategies", response_model=list[StrategyInfo])
def list_strategies() -> list[StrategyInfo]:
    return strategy_infos()
