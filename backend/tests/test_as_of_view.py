"""As-of discipline tests for AsOfMarketView.

These tests are the teeth of correctness invariant #1: an agent or strategy must never see
data dated after the simulation cutoff. The `_rejects_*` tests FAIL if the hard-fail guard is
removed from the view (the offending bar/article would be returned instead of raising).
"""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.data.as_of import AsOfMarketView, AsOfViolation
from app.data.types import Bar, NewsArticle

CUTOFF = date(2023, 6, 15)


def _bar(d: date, close: float = 100.0) -> Bar:
    ts = datetime(d.year, d.month, d.day, tzinfo=timezone.utc)
    return Bar(timestamp=ts, open=close, high=close, low=close, close=close, volume=1_000)


def _news(d: date, headline: str = "headline") -> NewsArticle:
    ts = datetime(d.year, d.month, d.day, 13, 30, tzinfo=timezone.utc)
    return NewsArticle(timestamp=ts, headline=headline, summary="summary")


class FakeClient:
    """A stand-in market data client that returns exactly what it is told to, and records
    the (start, end) window each call was asked for."""

    def __init__(self, bars: list[Bar] | None = None, news: list[NewsArticle] | None = None):
        self._bars = bars or []
        self._news = news or []
        self.bar_calls: list[tuple[date, date]] = []
        self.news_calls: list[tuple[date, date]] = []

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]:
        self.bar_calls.append((start, end))
        return list(self._bars)

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]:
        self.news_calls.append((start, end))
        return list(self._news)


# ----- bars -----


def test_daily_bars_rejects_bar_after_cutoff():
    """A bar dated after the cutoff must hard-fail. Removing the guard breaks this test."""
    client = FakeClient(bars=[_bar(CUTOFF - timedelta(days=1)), _bar(CUTOFF + timedelta(days=1))])
    view = AsOfMarketView(CUTOFF, client)
    with pytest.raises(AsOfViolation):
        view.daily_bars("AAPL", lookback=10)


def test_daily_bars_returns_bars_within_cutoff():
    bars = [_bar(CUTOFF - timedelta(days=2)), _bar(CUTOFF - timedelta(days=1)), _bar(CUTOFF)]
    view = AsOfMarketView(CUTOFF, FakeClient(bars=bars))
    out = view.daily_bars("AAPL", lookback=10)
    assert [b.timestamp.date() for b in out] == [b.timestamp.date() for b in bars]


def test_daily_bars_slices_to_lookback():
    bars = [_bar(CUTOFF - timedelta(days=i)) for i in range(10, 0, -1)]  # 10 bars, all <= cutoff
    view = AsOfMarketView(CUTOFF, FakeClient(bars=bars))
    out = view.daily_bars("AAPL", lookback=3)
    assert len(out) == 3
    assert out == bars[-3:]


def test_daily_bars_never_requests_data_after_cutoff():
    client = FakeClient(bars=[_bar(CUTOFF)])
    view = AsOfMarketView(CUTOFF, client)
    view.daily_bars("AAPL", lookback=10)
    (start, end) = client.bar_calls[0]
    assert end <= CUTOFF
    assert start < end


# ----- news -----


def test_latest_news_rejects_article_after_cutoff():
    """A news article dated after the cutoff must hard-fail."""
    client = FakeClient(news=[_news(CUTOFF), _news(CUTOFF + timedelta(days=1))])
    view = AsOfMarketView(CUTOFF, client)
    with pytest.raises(AsOfViolation):
        view.latest_news("AAPL")


def test_latest_news_returns_articles_within_cutoff():
    articles = [_news(CUTOFF - timedelta(days=3), "a"), _news(CUTOFF, "b")]
    view = AsOfMarketView(CUTOFF, FakeClient(news=articles))
    out = view.latest_news("AAPL", limit=5)
    assert {a.headline for a in out} == {"a", "b"}


def test_latest_news_never_requests_data_after_cutoff():
    client = FakeClient(news=[_news(CUTOFF)])
    view = AsOfMarketView(CUTOFF, client)
    view.latest_news("AAPL")
    (start, end) = client.news_calls[0]
    assert end <= CUTOFF
    assert start < end


# ----- macro -----


def test_macro_series_is_numeric_only():
    """macro_series returns a flat dict of numbers — no dates, strings, or future knowledge."""
    # Enough history for the proxy ETFs the macro view reads.
    bars = [_bar(CUTOFF - timedelta(days=i), close=100 + i * 0.1) for i in range(60, -1, -1)]
    view = AsOfMarketView(CUTOFF, FakeClient(bars=bars))
    series = view.macro_series()
    assert series, "expected a non-empty macro series"
    for key, value in series.items():
        assert isinstance(key, str)
        assert isinstance(value, (int, float)) and not isinstance(value, bool)


def test_macro_series_rejects_proxy_bar_after_cutoff():
    """macro_series reads bars through the same guard, so future proxy data hard-fails too."""
    bars = [_bar(CUTOFF), _bar(CUTOFF + timedelta(days=1))]
    view = AsOfMarketView(CUTOFF, FakeClient(bars=bars))
    with pytest.raises(AsOfViolation):
        view.macro_series()
