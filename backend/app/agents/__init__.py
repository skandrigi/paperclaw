"""Advisor agent registry.

build_agent(name, llm, cache) constructs one of the three advisors. The runner builds only the
advisors enabled in the RunConfig, and runs them only on strategy-proposed candidates.
"""

from __future__ import annotations

from app.agents.base import AgentBase, LlmClient, OpinionCache
from app.agents.chart import ChartAgent
from app.agents.macro import MacroAgent
from app.agents.news import NewsAgent
from app.models.schemas import Agent

_REGISTRY: dict[str, type[AgentBase]] = {
    ChartAgent.agent: ChartAgent,
    NewsAgent.agent: NewsAgent,
    MacroAgent.agent: MacroAgent,
}


def build_agent(name: Agent, llm: LlmClient, cache: OpinionCache) -> AgentBase:
    try:
        cls = _REGISTRY[name]
    except KeyError:  # pragma: no cover - guarded by the contract enum
        raise ValueError(f"unknown agent: {name}")
    return cls(llm, cache)


__all__ = ["AgentBase", "build_agent"]
