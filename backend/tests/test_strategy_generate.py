"""Tests for the natural-language strategy generator and POST /strategies/generate.

The generator asks a local model to FILL the StrategySpec schema, strict-validates the result
(retrying once), caches by normalized description, and never executes model output. These use a
fake LLM so they're fast and deterministic; a separate file carries the real-Ollama smoke test.
"""

from fastapi.testclient import TestClient

import pytest
from pydantic import ValidationError

from app.api.strategies import get_generator
from app.main import app
from app.models.schemas import StrategyConfig
from app.strategies import build_strategy
from app.strategies.generator import (
    GeneratedStrategy,
    StrategyGenerationError,
    StrategyGenerator,
)

VALID = (
    '{"conditions":[{"indicator":"rsi","period":14,"operator":"lt","threshold":30}],'
    '"combine":"all","side":"buy","target_weight":0.2}'
)
# JSON but violates the schema (target_weight out of range) — must fail strict validation.
INVALID_RANGE = (
    '{"conditions":[{"indicator":"rsi","period":14,"operator":"lt","threshold":30}],'
    '"combine":"all","side":"buy","target_weight":1.5}'
)


class FakeLlm:
    """Returns queued raw responses and records calls + the schema it was constrained with."""

    def __init__(self, responses: list[str]):
        self.responses = list(responses)
        self.calls = 0
        self.schemas: list[dict] = []

    def complete(self, system: str, user: str, schema: dict) -> str:
        self.calls += 1
        self.schemas.append(schema)
        return self.responses.pop(0)


# ----- generator: happy path + structured-output contract -----


def test_generates_validated_strategy():
    gen = StrategyGenerator(FakeLlm([VALID]))
    result = gen.generate("Buy when the 14-day RSI drops below 30.")
    assert isinstance(result, GeneratedStrategy)
    assert result.type == "nl_generated"
    assert result.name
    assert result.spec.side == "buy"
    assert result.spec.target_weight == 0.2
    assert result.spec.conditions[0].indicator == "rsi"
    assert result.spec.conditions[0].period == 14


def test_generator_constrains_output_to_the_spec_schema():
    llm = FakeLlm([VALID])
    StrategyGenerator(llm).generate("rsi oversold")
    props = llm.schemas[0].get("properties", {})
    assert {"conditions", "combine", "side", "target_weight"} <= set(props)


def test_generated_spec_is_runnable_through_the_engine():
    result = StrategyGenerator(FakeLlm([VALID])).generate("rsi oversold")
    strat = build_strategy(StrategyConfig(type="nl_generated", params=result.spec.model_dump()))
    assert strat.type == "nl_generated"  # the spec round-trips into a real strategy


# ----- strict validation + single retry -----


def test_retries_once_on_invalid_then_succeeds():
    llm = FakeLlm(["not json at all", VALID])
    result = StrategyGenerator(llm).generate("rsi oversold")
    assert result.spec.conditions[0].indicator == "rsi"
    assert llm.calls == 2


def test_schema_violation_triggers_retry():
    llm = FakeLlm([INVALID_RANGE, VALID])
    result = StrategyGenerator(llm).generate("rsi oversold")
    assert result.spec.target_weight == 0.2  # used the valid retry, not the out-of-range one
    assert llm.calls == 2


def test_raises_typed_error_after_two_failures():
    llm = FakeLlm(["nonsense", INVALID_RANGE])
    with pytest.raises(StrategyGenerationError):
        StrategyGenerator(llm).generate("rsi oversold")
    assert llm.calls == 2


class PromptRecordingLlm:
    """Returns queued responses and records each user prompt it was given."""

    def __init__(self, responses: list[str]):
        self.responses = list(responses)
        self.user_prompts: list[str] = []

    def complete(self, system: str, user: str, schema: dict) -> str:
        self.user_prompts.append(user)
        return self.responses.pop(0)


def test_retry_feeds_the_validation_error_back_to_the_model():
    # With a deterministic local model (temperature 0), an identical retry prompt yields the same
    # invalid output. The retry must include what went wrong so the model can correct itself.
    llm = PromptRecordingLlm([INVALID_RANGE, VALID])
    StrategyGenerator(llm).generate("rsi oversold")
    assert len(llm.user_prompts) == 2
    assert llm.user_prompts[1] != llm.user_prompts[0]
    assert "invalid" in llm.user_prompts[1].lower()


# ----- caching by normalized description -----


def test_identical_description_is_a_cache_hit():
    llm = FakeLlm([VALID])  # only one response available
    gen = StrategyGenerator(llm)
    a = gen.generate("Buy when RSI < 30")
    b = gen.generate("Buy when RSI < 30")
    assert llm.calls == 1
    assert a == b


def test_cache_key_is_normalized_for_case_and_whitespace():
    llm = FakeLlm([VALID])
    gen = StrategyGenerator(llm)
    gen.generate("Buy when RSI < 30")
    gen.generate("  buy   when rsi < 30 ")  # same after normalization
    assert llm.calls == 1


# ----- endpoint: POST /strategies/generate -----


def _override(llm: FakeLlm):
    app.dependency_overrides[get_generator] = lambda: StrategyGenerator(llm)


def teardown_function():
    app.dependency_overrides.clear()


def test_endpoint_returns_generated_strategy():
    _override(FakeLlm([VALID]))
    client = TestClient(app)
    resp = client.post("/strategies/generate", json={"description": "Buy when RSI < 30"})
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) == {"name", "type", "spec"}
    assert body["type"] == "nl_generated"
    assert body["spec"]["conditions"][0]["indicator"] == "rsi"


def test_endpoint_returns_422_when_generation_fails():
    _override(FakeLlm(["garbage", INVALID_RANGE]))
    client = TestClient(app)
    resp = client.post("/strategies/generate", json={"description": "something impossible"})
    assert resp.status_code == 422
    assert "detail" in resp.json()
