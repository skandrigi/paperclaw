"""Strategy endpoints.

GET /strategies — list pickable strategies and their parameter schemas, backed by the registry.
POST /strategies/generate — translate a plain-English description into a validated, declarative
StrategySpec using the local model. It generates + validates but does NOT run a backtest, and it
never executes model output (the spec is interpreted deterministically by the engine).
"""

from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException

from app.models.schemas import StrategyInfo
from app.strategies import strategy_infos
from app.strategies.generator import (
    GeneratedStrategy,
    StrategyGenerateRequest,
    StrategyGenerationError,
    StrategyGenerator,
)

router = APIRouter(tags=["strategies"])


@lru_cache(maxsize=1)
def _default_generator() -> StrategyGenerator:
    # Built lazily so importing this module (and the tests, which inject a fake) needs no Ollama.
    from app.agents.ollama_client import get_llm

    return StrategyGenerator(get_llm())


def get_generator() -> StrategyGenerator:
    """FastAPI dependency: the process-wide generator. Overridden in tests with a fake LLM."""
    return _default_generator()


@router.get("/strategies", response_model=list[StrategyInfo])
def list_strategies() -> list[StrategyInfo]:
    return strategy_infos()


@router.post("/strategies/generate", response_model=GeneratedStrategy)
def generate_strategy(
    req: StrategyGenerateRequest,
    generator: StrategyGenerator = Depends(get_generator),
) -> GeneratedStrategy:
    try:
        return generator.generate(req.description, req.universe)
    except StrategyGenerationError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
