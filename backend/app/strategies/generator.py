"""Natural-language strategy generator: plain English -> validated StrategySpec.

A local model (Ollama) is asked to FILL the StrategySpec schema (passed as a structured-output
constraint). The raw output is strict-validated against the allowed enums and value ranges; on
failure we retry once, then raise a typed error (surfaced as HTTP 422). No model output is ever
compiled or executed — the validated spec is interpreted deterministically by the engine.

Results are cached by a normalized-description key so re-asking the same thing (modulo case and
whitespace) doesn't re-hit the slow local model.
"""

from __future__ import annotations

import hashlib
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, ValidationError

from app.agents.base import LlmClient
from app.strategies.nl_spec import StrategySpec

_MAX_ATTEMPTS = 2  # initial try + one retry


class StrategyGenerationError(RuntimeError):
    """The model could not produce a valid StrategySpec after a retry (-> HTTP 422)."""


# ----- request/response models (mirror the contract's StrategyGenerateRequest/GeneratedStrategy)
# Kept here, not in app/models, so the StrategySpec dependency stays in the strategies layer and
# the models package never imports from strategies (avoids an import cycle).


class StrategyGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: str
    universe: list[str] | None = None


class GeneratedStrategy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    type: Literal["nl_generated"] = "nl_generated"
    spec: StrategySpec


def _normalize(description: str) -> str:
    """Lowercase + collapse whitespace, so trivially different phrasings share a cache entry."""
    return " ".join(description.lower().split())


def _cache_key(description: str, universe: list[str] | None) -> str:
    payload = {"description": _normalize(description), "universe": sorted(universe or [])}
    blob = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _name_from(description: str) -> str:
    """A short, deterministic display name derived from the description (name is cosmetic; the
    model is constrained only to the safety-critical spec)."""
    cleaned = " ".join(description.strip().split())
    if not cleaned:
        return "Generated strategy"
    short = cleaned[:60].rstrip(" .,")
    return short[0].upper() + short[1:]


def _build_prompt(
    description: str, universe: list[str] | None, error: str | None = None
) -> tuple[str, str]:
    system = (
        "You translate a plain-English trading idea into a STRICT JSON strategy spec. Output "
        "ONLY JSON matching the provided schema — no prose. Rules: "
        "indicator is one of sma, ema, rsi, price, volume. "
        "sma/ema/rsi REQUIRE an integer period; price and volume take NO period (omit it). "
        "An 'N-day' or 'N-period' moving average is indicator sma (or ema) with period N — never "
        "price with a period. "
        "Each condition compares ONE indicator to a NUMERIC threshold; you cannot compare two "
        "indicators to each other, so pick a concrete number for threshold. "
        "operator is one of gt, lt, cross_above, cross_below (gt/lt compare now to threshold; "
        "cross_above/cross_below detect an edge versus the prior bar). "
        "combine is all (AND) or any (OR). side is buy or sell. "
        "target_weight is a fraction between 0 and 1 (e.g. 0.2 = 20% of equity). "
        "Use the smallest set of conditions that captures the idea."
    )
    parts = [f"Description: {description.strip()}"]
    if universe:
        parts.append(f"Universe (context only): {', '.join(universe)}")
    if error:
        # Deterministic models repeat themselves; feed the rejection back so the retry can correct.
        parts.append(
            f"Your previous answer was INVALID and was rejected: {error} "
            "Return corrected JSON that fixes exactly this problem."
        )
    parts.append("Return the JSON spec now.")
    return system, "\n".join(parts)


class StrategyGenerator:
    """Generates and validates declarative strategies from descriptions, with a description cache."""

    def __init__(self, llm: LlmClient, cache: dict[str, GeneratedStrategy] | None = None):
        self.llm = llm
        self._cache: dict[str, GeneratedStrategy] = cache if cache is not None else {}

    def generate(self, description: str, universe: list[str] | None = None) -> GeneratedStrategy:
        key = _cache_key(description, universe)
        cached = self._cache.get(key)
        if cached is not None:
            return cached
        spec = self._invoke(description, universe)
        result = GeneratedStrategy(name=_name_from(description), spec=spec)
        self._cache[key] = result
        return result

    def _invoke(self, description: str, universe: list[str] | None) -> StrategySpec:
        """Call the model; strict-validate; retry once (feeding the error back); raise if still bad."""
        schema = StrategySpec.model_json_schema()
        last_error: str | None = None
        for _ in range(_MAX_ATTEMPTS):
            system, user = _build_prompt(description, universe, error=last_error)
            raw = self.llm.complete(system, user, schema)
            try:
                return StrategySpec.model_validate_json(raw)
            except (ValidationError, ValueError) as exc:
                last_error = str(exc)
        raise StrategyGenerationError(
            f"could not generate a valid strategy from the description: {last_error}"
        )
