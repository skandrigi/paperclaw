"""In-memory market data client backed by pre-fetched panels.

The runner fetches each symbol's bars (and news, if a news advisor is enabled) ONCE for the
whole window, then serves every per-day AsOfMarketView from these panels — so a backtest makes
a bounded number of vendor calls instead of one per day per symbol. Implements MarketDataClient,
including the windowing the as-of guard relies on.
"""

from __future__ import annotations

from datetime import date

from app.data.as_of import MarketDataClient
from app.data.types import Bar, NewsArticle


class PanelMarketDataClient(MarketDataClient):
    def __init__(
        self,
        bars: dict[str, list[Bar]],
        news: dict[str, list[NewsArticle]] | None = None,
    ):
        self._bars = bars
        self._news = news or {}

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]:
        return [b for b in self._bars.get(symbol, []) if start <= b.timestamp.date() <= end]

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]:
        return [a for a in self._news.get(symbol, []) if start <= a.timestamp.date() <= end]
