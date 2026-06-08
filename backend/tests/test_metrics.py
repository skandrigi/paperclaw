"""Backtest metric computation."""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.engine.metrics import compute_metrics
from app.models.schemas import EquityPoint, Fill


def _curve(values: list[float]) -> list[EquityPoint]:
    base = date(2023, 6, 1)
    return [EquityPoint(date=base + timedelta(days=i), equity=v) for i, v in enumerate(values)]


def _fill(symbol, side, qty, price) -> Fill:
    return Fill(symbol=symbol, side=side, qty=qty, price=price, slippage=0.0, commission=0.0,
                timestamp=datetime(2023, 6, 1, tzinfo=timezone.utc))


def test_total_return_uses_starting_capital():
    m = compute_metrics(_curve([100_000, 101_000, 102_000]), [], starting_capital=100_000)
    assert m.total_return == pytest.approx(0.02)


def test_max_drawdown_is_largest_peak_to_trough():
    # peak 102k then trough 96.9k -> dd ~ 0.05
    m = compute_metrics(_curve([100_000, 102_000, 96_900, 101_000]), [], starting_capital=100_000)
    assert m.max_drawdown == pytest.approx(0.05, abs=1e-6)


def test_num_trades_counts_fills():
    fills = [_fill("AAA", "buy", 100, 100), _fill("AAA", "sell", 100, 110), _fill("BBB", "buy", 50, 20)]
    m = compute_metrics(_curve([100_000, 100_500]), fills, starting_capital=100_000)
    assert m.num_trades == 3


def test_win_rate_is_fraction_of_profitable_closed_trades():
    fills = [
        _fill("AAA", "buy", 100, 100), _fill("AAA", "sell", 100, 110),  # +10/sh -> win
        _fill("BBB", "buy", 100, 100), _fill("BBB", "sell", 100, 90),   # -10/sh -> loss
    ]
    m = compute_metrics(_curve([100_000, 100_500]), fills, starting_capital=100_000)
    assert m.win_rate == pytest.approx(0.5)


def test_sharpe_zero_when_no_variance():
    m = compute_metrics(_curve([100_000, 100_000, 100_000]), [], starting_capital=100_000)
    assert m.sharpe == 0.0


def test_empty_curve_is_all_zero():
    m = compute_metrics([], [], starting_capital=100_000)
    assert (m.total_return, m.sharpe, m.max_drawdown, m.win_rate, m.num_trades) == (0.0, 0.0, 0.0, 0.0, 0)


def test_sharpe_positive_for_steady_gains():
    m = compute_metrics(_curve([100_000, 101_000, 102_010, 103_030]), [], starting_capital=100_000)
    assert m.sharpe > 0
