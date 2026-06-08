"""Backtest metrics computed from the equity curve and the executed fills.

  * total_return  — final equity vs starting capital.
  * sharpe        — annualized (sqrt(252)) mean/stdev of daily equity returns; 0 without variance.
  * max_drawdown  — largest peak-to-trough equity decline (positive fraction).
  * win_rate      — fraction of closed round-trips that were profitable (realized P&L > 0).
  * num_trades    — number of executed fills.

win_rate replays fills per symbol with a running average cost; each sell realizes P&L against
that basis. A run with no closed trades reports win_rate 0.
"""

from __future__ import annotations

from statistics import mean, pstdev

from app.models.schemas import BacktestMetrics, EquityPoint, Fill

_TRADING_DAYS_PER_YEAR = 252


def compute_metrics(
    equity_curve: list[EquityPoint], fills: list[Fill], starting_capital: float
) -> BacktestMetrics:
    if not equity_curve:
        return BacktestMetrics(
            total_return=0.0, sharpe=0.0, max_drawdown=0.0, win_rate=0.0, num_trades=0
        )

    equities = [p.equity for p in equity_curve]
    final = equities[-1]
    total_return = (final / starting_capital - 1.0) if starting_capital else 0.0

    returns = [
        equities[i] / equities[i - 1] - 1.0
        for i in range(1, len(equities))
        if equities[i - 1]
    ]
    sharpe = 0.0
    if len(returns) >= 2:
        sd = pstdev(returns)
        if sd > 0:
            sharpe = (mean(returns) / sd) * (_TRADING_DAYS_PER_YEAR ** 0.5)

    max_drawdown = _max_drawdown(equities)
    win_rate = _win_rate(fills)

    return BacktestMetrics(
        total_return=round(total_return, 6),
        sharpe=round(sharpe, 6),
        max_drawdown=round(max_drawdown, 6),
        win_rate=round(win_rate, 6),
        num_trades=len([f for f in fills if f.qty > 0]),
    )


def _max_drawdown(equities: list[float]) -> float:
    peak = equities[0]
    worst = 0.0
    for e in equities:
        peak = max(peak, e)
        if peak > 0:
            worst = max(worst, (peak - e) / peak)
    return worst


def _win_rate(fills: list[Fill]) -> float:
    avg_cost: dict[str, float] = {}
    qty: dict[str, float] = {}
    wins = 0
    closed = 0
    for f in fills:
        if f.side == "buy":
            prev_qty = qty.get(f.symbol, 0.0)
            new_qty = prev_qty + f.qty
            avg_cost[f.symbol] = (
                (avg_cost.get(f.symbol, 0.0) * prev_qty + f.price * f.qty) / new_qty
                if new_qty else 0.0
            )
            qty[f.symbol] = new_qty
        else:  # sell -> realizes P&L against the running average cost
            closed += 1
            if f.price > avg_cost.get(f.symbol, f.price):
                wins += 1
            qty[f.symbol] = max(qty.get(f.symbol, 0.0) - f.qty, 0.0)
    return wins / closed if closed else 0.0
