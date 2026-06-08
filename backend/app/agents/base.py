"""Advisor agent base: the shared opine() flow, the LLM contract, and inputs hashing.

Flow for opine(view, candidate):
  1. gather as-of inputs from the view (this is where the as-of guard fires if the data layer
     ever leaks future data — the model is never reached),
  2. compute inputs_hash = sha256(agent + symbol + as_of_date + a digest of the actual inputs),
  3. on a cache hit, return the stored opinion (no model call — invariant #4),
  4. otherwise call the local model for a structured opinion (validated; one retry on garbage),
  5. assemble the AgentOpinion, cache it, return it.

Agents opine ONLY on strategy-proposed candidates, never the whole universe (invariant #4).
The model returns just {stance, confidence, rationale}; agent/symbol/as_of_date/inputs_hash are
filled deterministically by the agent so caching and reproducibility hold.
"""

from __future__ import annotations

import hashlib
import json
from abc import ABC, abstractmethod
from typing import Any, ClassVar, Protocol

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.data.as_of import AsOfMarketView
from app.models.schemas import Agent, AgentOpinion, TradeProposal


class AgentOutputError(RuntimeError):
    """Raised when the model fails to produce a valid opinion after a retry."""


class LlmClient(Protocol):
    """Returns a raw JSON string for the given prompt, constrained to `schema`."""

    def complete(self, system: str, user: str, schema: dict[str, Any]) -> str: ...


class OpinionCache(Protocol):
    def get(self, inputs_hash: str) -> AgentOpinion | None: ...

    def put(self, opinion: AgentOpinion) -> None: ...


class _LlmOpinion(BaseModel):
    """The strict shape we require back from the model. extra='forbid' rejects stray keys."""

    model_config = ConfigDict(extra="forbid")

    stance: str
    confidence: float = Field(ge=0, le=1)
    rationale: str

    def validated_stance(self) -> str:
        if self.stance not in ("buy", "hold", "sell"):
            raise ValueError(f"invalid stance: {self.stance}")
        return self.stance


def compute_inputs_hash(agent: str, symbol: str, as_of_date, inputs: dict[str, Any]) -> str:
    """Stable digest of everything the agent saw. Same inputs -> same key -> cache hit."""
    payload = {
        "agent": agent,
        "symbol": symbol,
        "as_of_date": as_of_date.isoformat(),
        "inputs": inputs,
    }
    blob = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return "sha256:" + hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _round(value: float, ndigits: int = 6) -> float:
    """Round floats so tiny representation jitter can't change the inputs_hash."""
    return round(float(value), ndigits)


class AgentBase(ABC):
    agent: ClassVar[Agent]

    def __init__(self, llm: LlmClient, cache: OpinionCache):
        self.llm = llm
        self.cache = cache

    # ----- subclass hooks -----

    @abstractmethod
    def gather_inputs(self, view: AsOfMarketView, candidate: TradeProposal) -> dict[str, Any]:
        """Return the as-of, JSON-serializable inputs this agent reasons from."""

    @abstractmethod
    def build_prompt(self, candidate: TradeProposal, inputs: dict[str, Any]) -> tuple[str, str]:
        """Return (system, user) prompt text built only from `inputs`."""

    # ----- orchestration -----

    def opine(self, view: AsOfMarketView, candidate: TradeProposal) -> AgentOpinion:
        inputs = self.gather_inputs(view, candidate)  # as-of guard fires here if data leaks
        inputs_hash = compute_inputs_hash(self.agent, candidate.symbol, view.cutoff_date, inputs)

        cached = self.cache.get(inputs_hash)
        if cached is not None:
            return cached

        system, user = self.build_prompt(candidate, inputs)
        parsed = self._invoke(system, user)
        opinion = AgentOpinion(
            agent=self.agent,
            symbol=candidate.symbol,
            as_of_date=view.cutoff_date,
            stance=parsed.validated_stance(),
            confidence=parsed.confidence,
            rationale=parsed.rationale,
            inputs_hash=inputs_hash,
        )
        self.cache.put(opinion)
        return opinion

    def _invoke(self, system: str, user: str) -> _LlmOpinion:
        """Call the model; validate strictly; retry once (local models botch structure)."""
        schema = _LlmOpinion.model_json_schema()
        last_error: Exception | None = None
        for _ in range(2):
            raw = self.llm.complete(system, user, schema)
            try:
                parsed = _LlmOpinion.model_validate_json(raw)
                parsed.validated_stance()
                return parsed
            except (ValidationError, ValueError) as exc:
                last_error = exc
        raise AgentOutputError(
            f"{self.agent} agent: model returned invalid output twice: {last_error}"
        )
