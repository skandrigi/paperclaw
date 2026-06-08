"""Advisor agent tests: structured-output parsing + retry, inputs_hash caching, and the
as-of proof (an agent cannot see data dated after as_of_date)."""

from datetime import date, timedelta

import pytest

from app.agents import build_agent
from app.agents.base import AgentOutputError
from app.agents.cache import DbOpinionCache, InMemoryOpinionCache
from app.data.as_of import AsOfMarketView, AsOfViolation
from app.models.schemas import TradeProposal
from tests.fakes import (
    DictMarketDataClient,
    LeakyMarketDataClient,
    bars_from_closes,
    make_bar,
    make_news,
)

CUTOFF = date(2023, 6, 15)
VALID = '{"stance": "buy", "confidence": 0.7, "rationale": "Momentum looks constructive."}'


class FakeLlm:
    """Records calls and returns queued raw responses (simulating the local model)."""

    def __init__(self, responses: list[str]):
        self.responses = list(responses)
        self.calls = 0
        self.schemas: list[dict] = []
        self.prompts: list[tuple[str, str]] = []

    def complete(self, system: str, user: str, schema: dict) -> str:
        self.calls += 1
        self.schemas.append(schema)
        self.prompts.append((system, user))
        return self.responses.pop(0)


def _candidate(symbol: str = "AAA") -> TradeProposal:
    return TradeProposal(symbol=symbol, side="buy", target_weight=0.5, reason="strategy buy")


def _chart_view(closes: list[float], *, leaky: bool = False) -> AsOfMarketView:
    cls = LeakyMarketDataClient if leaky else DictMarketDataClient
    return AsOfMarketView(CUTOFF, cls(bars={"AAA": bars_from_closes(closes, CUTOFF)}))


# ----- structured output -----


def test_agent_returns_validated_opinion():
    llm = FakeLlm([VALID])
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    op = agent.opine(_chart_view([10, 11, 12, 13, 14]), _candidate())
    assert op.agent == "chart"
    assert op.symbol == "AAA"
    assert op.as_of_date == CUTOFF
    assert op.stance == "buy"
    assert op.confidence == 0.7
    assert op.rationale
    assert op.inputs_hash.startswith("sha256:")


def test_agent_requests_structured_output_schema():
    llm = FakeLlm([VALID])
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    agent.opine(_chart_view([10, 11, 12, 13, 14]), _candidate())
    props = llm.schemas[0].get("properties", {})
    assert {"stance", "confidence", "rationale"} <= set(props)


def test_agent_retries_once_on_malformed_then_succeeds():
    llm = FakeLlm(["not json at all", VALID])
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    op = agent.opine(_chart_view([10, 11, 12, 13, 14]), _candidate())
    assert op.stance == "buy"
    assert llm.calls == 2  # one malformed, one good


def test_agent_raises_after_two_malformed():
    llm = FakeLlm(["nope", '{"stance": "sideways"}'])  # second is JSON but invalid stance
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    with pytest.raises(AgentOutputError):
        agent.opine(_chart_view([10, 11, 12, 13, 14]), _candidate())
    assert llm.calls == 2


def test_confidence_out_of_range_is_rejected():
    llm = FakeLlm(['{"stance":"buy","confidence":1.5,"rationale":"x"}', VALID])
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    op = agent.opine(_chart_view([10, 11, 12, 13, 14]), _candidate())
    assert op.confidence == 0.7  # fell through to the retry's valid response


# ----- caching -----


def test_second_call_is_a_cache_hit():
    llm = FakeLlm([VALID])  # only ONE response available
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    view = _chart_view([10, 11, 12, 13, 14])
    first = agent.opine(view, _candidate())
    second = agent.opine(view, _candidate())
    assert llm.calls == 1  # second served from cache, no model call
    assert first == second


def test_inputs_hash_is_deterministic_for_same_inputs():
    view = _chart_view([10, 11, 12, 13, 14])
    a = build_agent("chart", FakeLlm([VALID]), InMemoryOpinionCache()).opine(view, _candidate())
    b = build_agent("chart", FakeLlm([VALID]), InMemoryOpinionCache()).opine(view, _candidate())
    assert a.inputs_hash == b.inputs_hash


def test_db_cache_round_trips_and_skips_llm(db_session):
    cache = DbOpinionCache(db_session)
    view = _chart_view([10, 11, 12, 13, 14])
    llm = FakeLlm([VALID])
    op1 = build_agent("chart", llm, cache).opine(view, _candidate())
    # A fresh agent + fresh (empty) FakeLlm: must hit the DB cache, never call the model.
    empty_llm = FakeLlm([])
    op2 = build_agent("chart", empty_llm, DbOpinionCache(db_session)).opine(view, _candidate())
    assert empty_llm.calls == 0
    assert op1 == op2


# ----- as-of proof: an agent cannot see data past as_of_date -----


def test_chart_agent_cannot_see_bar_after_cutoff():
    leaky = LeakyMarketDataClient(
        bars={"AAA": bars_from_closes([10, 11, 12], CUTOFF) + [make_bar(CUTOFF + timedelta(days=1), 99)]}
    )
    llm = FakeLlm([VALID])
    agent = build_agent("chart", llm, InMemoryOpinionCache())
    with pytest.raises(AsOfViolation):
        agent.opine(AsOfMarketView(CUTOFF, leaky), _candidate())
    assert llm.calls == 0  # blew up before ever reaching the model


def test_news_agent_cannot_see_article_after_cutoff():
    leaky = LeakyMarketDataClient(
        news={"AAA": [make_news(CUTOFF, "ok"), make_news(CUTOFF + timedelta(days=1), "future")]}
    )
    llm = FakeLlm([VALID])
    agent = build_agent("news", llm, InMemoryOpinionCache())
    with pytest.raises(AsOfViolation):
        agent.opine(AsOfMarketView(CUTOFF, leaky), _candidate())
    assert llm.calls == 0


# ----- macro happy path (numeric as-of inputs) -----


def test_macro_agent_runs_on_numeric_series():
    closes = [100 + i * 0.1 for i in range(60)]
    bars = {etf: bars_from_closes(closes, CUTOFF) for etf in ("SPY", "IEF", "XLK", "XLF", "XLE", "XLV")}
    view = AsOfMarketView(CUTOFF, DictMarketDataClient(bars=bars))
    op = build_agent("macro", FakeLlm([VALID]), InMemoryOpinionCache()).opine(view, _candidate())
    assert op.agent == "macro" and op.stance == "buy"
