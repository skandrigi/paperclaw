"""Macro advisor: reasons ONLY from the as-of numeric macro series.

Inputs are purely quantitative (volatility proxy, treasury-ETF level, sector returns) computed
as of the cutoff. The prompt forbids assuming any knowledge of events after the as-of date.
"""

from __future__ import annotations

from typing import Any

from app.agents.base import AgentBase, _round
from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal


class MacroAgent(AgentBase):
    agent = "macro"

    def gather_inputs(self, view: AsOfMarketView, candidate: TradeProposal) -> dict[str, Any]:
        series = view.macro_series()
        return {
            "as_of_date": view.cutoff_date.isoformat(),
            "macro": {k: _round(v) for k, v in series.items()},
        }

    def build_prompt(self, candidate: TradeProposal, inputs: dict[str, Any]) -> tuple[str, str]:
        system = (
            "You are a macro advisor. Reason ONLY from the numeric macro series provided, which "
            f"is as of {inputs['as_of_date']}. You have NO knowledge of any event after that "
            "date; do not speculate about the future. Higher volatility and falling sector "
            "returns are risk-off; the treasury level is a rates proxy. Respond ONLY as JSON: "
            '{"stance": "buy"|"hold"|"sell", "confidence": 0..1, "rationale": "<one sentence>"}.'
        )
        user = (
            f"Candidate {candidate.symbol} (strategy proposed {candidate.side}).\n"
            f"As-of macro series: {inputs['macro']}\n"
            "Give a stance on the broad risk environment for this candidate, with confidence "
            "and a one-sentence rationale."
        )
        return system, user
