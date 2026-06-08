"""Plain data carriers for the data layer.

Deliberately decoupled from any vendor SDK: the Alpaca wrapper maps SDK objects into these,
and AsOfMarketView / strategies / agents only ever see these. That keeps the as-of guard and
the tests independent of alpaca-py's object shapes.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Bar:
    """One daily OHLCV bar. `timestamp` is the bar's date (UTC-aware datetime)."""

    timestamp: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass(frozen=True)
class NewsArticle:
    """One news article. `timestamp` is when it was published (UTC-aware datetime)."""

    timestamp: datetime
    headline: str
    summary: str
