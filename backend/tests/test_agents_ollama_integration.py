"""Live Ollama smoke test for the chart agent.

Auto-skips unless Ollama is reachable at OLLAMA_BASE_URL with OLLAMA_MODEL pulled. When it runs,
it exercises the real structured-output path end to end (no fakes):

    ollama serve
    ollama pull llama3.1:8b   # or set OLLAMA_MODEL
    .venv/bin/python -m pytest tests/test_agents_ollama_integration.py -v
"""

from datetime import date

import httpx
import pytest

from app.agents import build_agent
from app.agents.cache import InMemoryOpinionCache
from app.agents.ollama_client import get_llm
from app.core.config import settings
from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal
from tests.fakes import DictMarketDataClient, bars_from_closes

CUTOFF = date(2023, 6, 15)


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


def test_chart_agent_real_ollama_returns_valid_opinion():
    closes = [100 + i for i in range(60)]
    view = AsOfMarketView(CUTOFF, DictMarketDataClient(bars={"AAA": bars_from_closes(closes, CUTOFF)}))
    candidate = TradeProposal(symbol="AAA", side="buy", target_weight=0.5, reason="strategy buy")
    op = build_agent("chart", get_llm(), InMemoryOpinionCache()).opine(view, candidate)
    assert op.agent == "chart"
    assert op.stance in ("buy", "hold", "sell")
    assert 0.0 <= op.confidence <= 1.0
    assert op.rationale
    assert op.inputs_hash.startswith("sha256:")
