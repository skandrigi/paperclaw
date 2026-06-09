"""Live Ollama smoke test for the natural-language strategy generator.

Auto-skips unless Ollama is reachable at OLLAMA_BASE_URL with OLLAMA_MODEL pulled. When it runs,
it exercises the real structured-output path end to end: a plain-English description -> a local
model -> a strict-validated StrategySpec that is runnable by the engine. Assertions are lenient
(small models vary) — the point is that whatever comes back is a VALID, runnable spec.

    set -a && . ../.env && set +a
    .venv/bin/python -m pytest tests/test_generator_ollama_integration.py -v
"""

import httpx
import pytest

from app.core.config import settings
from app.models.schemas import StrategyConfig
from app.strategies import build_strategy
from app.strategies.generator import GeneratedStrategy, StrategyGenerator
from app.agents.ollama_client import get_llm


def _ollama_available() -> bool:
    try:
        resp = httpx.get(f"{settings.ollama_base_url}/api/tags", timeout=2.0)
        if resp.status_code != 200:
            return False
        models = {m["name"] for m in resp.json().get("models", [])}
        return any(m == settings.ollama_model or m.startswith(settings.ollama_model) for m in models)
    except Exception:
        return False


pytestmark = pytest.mark.skipif(
    not _ollama_available(),
    reason="Ollama not reachable or model not pulled (set OLLAMA_BASE_URL / OLLAMA_MODEL)",
)


def test_generate_real_strategy_is_valid_and_runnable():
    gen = StrategyGenerator(get_llm())
    result = gen.generate("Buy when the 14-day RSI falls below 30.")

    assert isinstance(result, GeneratedStrategy)
    assert result.type == "nl_generated"
    assert result.name
    # Spec already passed strict validation; confirm it's non-trivial and engine-runnable.
    assert len(result.spec.conditions) >= 1
    assert 0.0 <= result.spec.target_weight <= 1.0
    strat = build_strategy(StrategyConfig(type="nl_generated", params=result.spec.model_dump()))
    assert strat.type == "nl_generated"
