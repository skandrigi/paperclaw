"""Small, dependency-free technical indicators operating on close-price lists (ascending)."""

from __future__ import annotations


def sma(values: list[float]) -> float:
    """Simple mean of `values`. Caller slices to the desired window."""
    return sum(values) / len(values)


def ema(values: list[float], period: int) -> float:
    """Exponential moving average over `values` (ascending), smoothing 2/(period+1).

    Seeded with the first value and rolled forward, so the result is deterministic for a fixed
    input series. Caller guarantees `values` is non-empty.
    """
    k = 2.0 / (period + 1)
    e = values[0]
    for v in values[1:]:
        e = v * k + e * (1.0 - k)
    return e


def rsi(closes: list[float], period: int) -> float:
    """Wilder's RSI over `period`, computed from the full `closes` series (ascending).

    Conventions: all-gains -> 100, all-losses -> 0, flat (no movement) -> 50 (neutral).
    Returns None-free: requires at least period + 1 closes (caller guards length).
    """
    deltas = [closes[i] - closes[i - 1] for i in range(1, len(closes))]
    gains = [max(d, 0.0) for d in deltas]
    losses = [max(-d, 0.0) for d in deltas]

    # Seed with the simple average over the first `period`, then Wilder-smooth the remainder.
    avg_gain = sma(gains[:period])
    avg_loss = sma(losses[:period])
    for i in range(period, len(deltas)):
        avg_gain = (avg_gain * (period - 1) + gains[i]) / period
        avg_loss = (avg_loss * (period - 1) + losses[i]) / period

    if avg_gain == 0 and avg_loss == 0:
        return 50.0
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - 100.0 / (1.0 + rs)
