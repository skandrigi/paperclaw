"""Thin Alpaca wrapper: daily bars + news, mapped into our plain Bar/NewsArticle types.

This is the only module that knows about alpaca-py object shapes. It implements the
MarketDataClient protocol that AsOfMarketView depends on. Backtest mode: market DATA and
NEWS only — no order/trading calls are ever made here.

Keys come from app/core/config.py. Clients are built lazily (on first use) so importing this
module — and running the unit tests, which inject a fake client — needs no credentials.
"""

from __future__ import annotations

from datetime import date, datetime, time, timezone
from functools import lru_cache

from app.core.config import settings
from app.data.as_of import AsOfMarketView, MarketDataClient
from app.data.types import Bar, NewsArticle


def _to_utc_datetime(d: date, end_of_day: bool = False) -> datetime:
    t = time(23, 59, 59) if end_of_day else time(0, 0, 0)
    return datetime.combine(d, t, tzinfo=timezone.utc)


class AlpacaMarketData(MarketDataClient):
    """Implements MarketDataClient against Alpaca's historical data + news APIs."""

    def __init__(self, api_key: str, secret_key: str):
        # Imported lazily so module import / tests don't require alpaca-py credentials.
        from alpaca.data.historical import StockHistoricalDataClient
        from alpaca.data.historical.news import NewsClient

        self._bars_client = StockHistoricalDataClient(api_key, secret_key)
        self._news_client = NewsClient(api_key, secret_key)

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]:
        from alpaca.data.requests import StockBarsRequest
        from alpaca.data.timeframe import TimeFrame

        request = StockBarsRequest(
            symbol_or_symbols=symbol,
            timeframe=TimeFrame.Day,
            start=_to_utc_datetime(start),
            end=_to_utc_datetime(end, end_of_day=True),
        )
        barset = self._bars_client.get_stock_bars(request)
        raw = barset.data.get(symbol, [])
        return [
            Bar(
                timestamp=b.timestamp,
                open=float(b.open),
                high=float(b.high),
                low=float(b.low),
                close=float(b.close),
                volume=float(b.volume),
            )
            for b in raw
        ]

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]:
        from alpaca.data.requests import NewsRequest

        request = NewsRequest(
            symbols=symbol,
            start=_to_utc_datetime(start),
            end=_to_utc_datetime(end, end_of_day=True),
            include_content=False,
        )
        newsset = self._news_client.get_news(request)
        return [
            NewsArticle(
                timestamp=n.created_at,
                headline=n.headline or "",
                summary=n.summary or "",
            )
            for n in newsset.data.get("news", [])
        ]


@lru_cache(maxsize=1)
def get_market_data_client() -> AlpacaMarketData:
    """The process-wide Alpaca data client, built once from config."""
    return AlpacaMarketData(settings.apca_api_key_id, settings.apca_api_secret_key)


def build_as_of_view(cutoff_date: date, client: MarketDataClient | None = None) -> AsOfMarketView:
    """Construct an AsOfMarketView for `cutoff_date`, backed by Alpaca unless a client is given."""
    return AsOfMarketView(cutoff_date, client or get_market_data_client())
