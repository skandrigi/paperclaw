"""Shared test doubles for the data layer.

DictMarketDataClient returns per-symbol bars/news from in-memory dicts and implements the
MarketDataClient protocol, so an AsOfMarketView can be built over crafted data with no network.
"""

from __future__ import annotations

from datetime import date, datetime, timezone

from app.data.types import Bar, NewsArticle


def make_bar(d: date, close: float, *, volume: float = 1_000.0) -> Bar:
    ts = datetime(d.year, d.month, d.day, tzinfo=timezone.utc)
    return Bar(timestamp=ts, open=close, high=close, low=close, close=close, volume=volume)


def bars_from_closes(closes: list[float], end: date) -> list[Bar]:
    """Build ascending daily bars ending on `end` (one calendar day apart, last = end)."""
    from datetime import timedelta

    n = len(closes)
    return [make_bar(end - timedelta(days=n - 1 - i), c) for i, c in enumerate(closes)]


def make_news(d: date, headline: str, summary: str = "") -> NewsArticle:
    ts = datetime(d.year, d.month, d.day, 13, 30, tzinfo=timezone.utc)
    return NewsArticle(timestamp=ts, headline=headline, summary=summary or headline)


class DictMarketDataClient:
    def __init__(
        self,
        bars: dict[str, list[Bar]] | None = None,
        news: dict[str, list[NewsArticle]] | None = None,
    ):
        self._bars = bars or {}
        self._news = news or {}

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]:
        return [b for b in self._bars.get(symbol, []) if start <= b.timestamp.date() <= end]

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]:
        return [a for a in self._news.get(symbol, []) if start <= a.timestamp.date() <= end]


class LeakyMarketDataClient(DictMarketDataClient):
    """A misbehaving client that ignores the requested window and returns everything it has.

    Simulates a vendor returning out-of-range rows, so the AsOfMarketView guard (not the
    request window) is what must catch future-dated data.
    """

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]:
        return list(self._bars.get(symbol, []))

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]:
        return list(self._news.get(symbol, []))
