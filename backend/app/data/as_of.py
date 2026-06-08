"""AsOfMarketView — the single, enforced entry point to market data during a backtest.

Correctness invariant #1 (as-of discipline): on simulation date D, nothing an agent or
strategy sees may be dated after D. This view is constructed with a cutoff date and wraps a
market data client. Every method:

  * requests data with `end <= cutoff` (never asks the vendor for the future), and
  * HARD-FAILS (raises AsOfViolation) if any returned bar/article is dated after the cutoff —
    defence in depth against an off-by-one in the request window or a vendor quirk.

Removing either guard makes the as-of tests fail. That is intentional.

Note on lookahead (invariant #2): this view exposes data *as known at the close of D*. A signal
computed here is meant to be FILLED at the next trading day's open by the execution layer — the
view itself never returns a price from after D.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from statistics import pstdev
from typing import Protocol

from app.data.types import Bar, NewsArticle


class AsOfViolation(RuntimeError):
    """Raised when data dated after the as-of cutoff leaks into the view."""


class MarketDataClient(Protocol):
    """The slice of a market data client AsOfMarketView depends on. The real Alpaca wrapper
    implements this; tests pass a fake."""

    def get_daily_bars(self, symbol: str, start: date, end: date) -> list[Bar]: ...

    def get_news(self, symbol: str, start: date, end: date) -> list[NewsArticle]: ...


# Proxy ETFs for the macro view. All read through the same as-of guard.
_MARKET_ETF = "SPY"          # broad market — volatility proxy
_TREASURY_ETF = "IEF"        # 7-10y treasuries — a rates/yield level proxy
_SECTOR_ETFS = ("XLK", "XLF", "XLE", "XLV")  # tech, financials, energy, health

# The non-universe symbols the macro view needs bars for. The runner pre-fetches these into the
# panel when the macro advisor is enabled, so macro_series() isn't served empty (all-zero) data.
MACRO_PROXY_SYMBOLS: tuple[str, ...] = (_MARKET_ETF, _TREASURY_ETF, *_SECTOR_ETFS)

_VOL_WINDOW = 21             # ~1 trading month for the volatility proxy
_SECTOR_WINDOW = 20          # trailing window for sector performance
_TRADING_DAYS_PER_YEAR = 252


def _as_date(ts: datetime | date) -> date:
    return ts.date() if isinstance(ts, datetime) else ts


class AsOfMarketView:
    def __init__(self, cutoff_date: date, client: MarketDataClient):
        self.cutoff_date = cutoff_date
        self.client = client

    # ----- the guard -----

    def _assert_within_cutoff(self, timestamps) -> None:
        for ts in timestamps:
            if _as_date(ts) > self.cutoff_date:
                raise AsOfViolation(
                    f"data dated {_as_date(ts)} exceeds as-of cutoff {self.cutoff_date}"
                )

    # ----- bars -----

    def daily_bars(self, symbol: str, lookback: int = 200) -> list[Bar]:
        """Up to `lookback` daily bars ending on or before the cutoff (most recent last).

        The request window ends at the cutoff (never the future); the returned bars are then
        guarded and sliced to the last `lookback`.
        """
        # Calendar span generous enough to contain `lookback` trading days (weekends/holidays).
        start = self.cutoff_date - timedelta(days=lookback * 2 + 10)
        bars = self.client.get_daily_bars(symbol, start, self.cutoff_date)
        self._assert_within_cutoff(b.timestamp for b in bars)
        bars = sorted(bars, key=lambda b: b.timestamp)
        return bars[-lookback:]

    # ----- news -----

    def latest_news(self, symbol: str, limit: int = 10, lookback_days: int = 30) -> list[NewsArticle]:
        """Up to `limit` most recent news articles published on or before the cutoff."""
        start = self.cutoff_date - timedelta(days=lookback_days)
        articles = self.client.get_news(symbol, start, self.cutoff_date)
        self._assert_within_cutoff(a.timestamp for a in articles)
        articles = sorted(articles, key=lambda a: a.timestamp)
        return articles[-limit:]

    # ----- macro -----

    def macro_series(self, as_of: date | None = None) -> dict[str, float]:
        """A flat, numeric-only as-of macro snapshot. No dates, no text, no future knowledge:

          * vol_proxy        — annualized stdev of recent market-ETF daily returns
          * treasury_level   — latest close of the treasury ETF (a rates/yield level proxy)
          * sector_<X>_ret   — trailing return of each sector ETF over the window

        `as_of` defaults to the cutoff and may not exceed it.
        """
        if as_of is None:
            as_of = self.cutoff_date
        if as_of > self.cutoff_date:
            raise AsOfViolation(f"as_of {as_of} exceeds cutoff {self.cutoff_date}")

        series: dict[str, float] = {}

        market = self.daily_bars(_MARKET_ETF, lookback=_VOL_WINDOW + 1)
        series["vol_proxy"] = _annualized_vol(market)

        treasury = self.daily_bars(_TREASURY_ETF, lookback=2)
        if treasury:
            series["treasury_level"] = treasury[-1].close

        for etf in _SECTOR_ETFS:
            bars = self.daily_bars(etf, lookback=_SECTOR_WINDOW + 1)
            series[f"sector_{etf}_ret"] = _trailing_return(bars)

        return series


def _annualized_vol(bars: list[Bar]) -> float:
    returns = _daily_returns(bars)
    if len(returns) < 2:
        return 0.0
    return pstdev(returns) * (_TRADING_DAYS_PER_YEAR ** 0.5)


def _trailing_return(bars: list[Bar]) -> float:
    if len(bars) < 2 or bars[0].close == 0:
        return 0.0
    return bars[-1].close / bars[0].close - 1.0


def _daily_returns(bars: list[Bar]) -> list[float]:
    out: list[float] = []
    for prev, cur in zip(bars, bars[1:]):
        if prev.close:
            out.append(cur.close / prev.close - 1.0)
    return out
