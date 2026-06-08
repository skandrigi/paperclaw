"""Chart advisor: reasons from as-of price action and indicators for the candidate symbol."""

from __future__ import annotations

from typing import Any

from app.agents.base import AgentBase, _round
from app.data.as_of import AsOfMarketView
from app.models.schemas import TradeProposal
from app.strategies.indicators import rsi, sma


class ChartAgent(AgentBase):
    agent = "chart"

    def gather_inputs(self, view: AsOfMarketView, candidate: TradeProposal) -> dict[str, Any]:
        bars = view.daily_bars(candidate.symbol, lookback=60)
        closes = [b.close for b in bars]
        inputs: dict[str, Any] = {"n_bars": len(closes)}
        if closes:
            inputs["last_close"] = _round(closes[-1])
        if len(closes) >= 20:
            inputs["sma_20"] = _round(sma(closes[-20:]))
        if len(closes) >= 50:
            inputs["sma_50"] = _round(sma(closes[-50:]))
        if len(closes) >= 15:
            inputs["rsi_14"] = _round(rsi(closes, 14), 2)
        if len(closes) >= 6:
            inputs["return_5d"] = _round(closes[-1] / closes[-6] - 1.0)
        if len(closes) >= 21:
            inputs["return_20d"] = _round(closes[-1] / closes[-21] - 1.0)
        return inputs

    def build_prompt(self, candidate: TradeProposal, inputs: dict[str, Any]) -> tuple[str, str]:
        system = (
            "You are a technical-analysis advisor. Judge the chart for ONE stock from the "
            "numeric indicators provided. Respond ONLY as JSON: "
            '{"stance": "buy"|"hold"|"sell", "confidence": 0..1, "rationale": "<one sentence>"}. '
            "Reason solely from the numbers given; do not invent prices or events."
        )
        user = (
            f"Symbol {candidate.symbol}. The strategy proposed a {candidate.side}.\n"
            f"As-of technicals: {inputs}\n"
            "Give your stance, confidence, and a one-sentence rationale."
        )
        return system, user
