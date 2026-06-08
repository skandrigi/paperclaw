"""News advisor: reasons ONLY from as-of headlines for the candidate symbol.

The prompt is hard-constrained to the supplied headlines and forbidden from assuming knowledge
of anything after the as-of date — the data layer already guarantees no future article reaches
here, and the prompt reinforces it so the model doesn't hallucinate later events.
"""

from __future__ import annotations

from typing import Any

from app.agents.base import AgentBase
from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal


class NewsAgent(AgentBase):
    agent = "news"

    def gather_inputs(self, view: AsOfMarketView, candidate: TradeProposal) -> dict[str, Any]:
        articles = view.latest_news(candidate.symbol, limit=10)
        return {
            "as_of_date": view.cutoff_date.isoformat(),
            "headlines": [
                {"date": a.timestamp.date().isoformat(), "headline": a.headline, "summary": a.summary}
                for a in articles
            ],
        }

    def build_prompt(self, candidate: TradeProposal, inputs: dict[str, Any]) -> tuple[str, str]:
        system = (
            "You are a news-sentiment advisor. You may reason ONLY from the headlines provided "
            f"below, all dated on or before {inputs['as_of_date']}. You have NO knowledge of any "
            "event after that date; do not speculate about the future or reference outside "
            'information. Respond ONLY as JSON: {"stance": "buy"|"hold"|"sell", '
            '"confidence": 0..1, "rationale": "<one sentence>"}.'
        )
        headlines = inputs["headlines"]
        body = "\n".join(f"- ({h['date']}) {h['headline']}" for h in headlines) or "(no recent news)"
        user = (
            f"Symbol {candidate.symbol}. The strategy proposed a {candidate.side}.\n"
            f"Headlines as of {inputs['as_of_date']}:\n{body}\n"
            "Give your stance, confidence, and a one-sentence rationale."
        )
        return system, user
