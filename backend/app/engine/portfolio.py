"""In-memory portfolio threaded through the backtest.

Tracks cash and per-symbol positions (qty + average cost). The runner mutates it via the
execution layer and snapshots it into each ledger entry. `snapshot()` produces the contract
PortfolioSnapshot (cash, equity, positions) marked at a supplied price map.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.models.schemas import PortfolioSnapshot, Position


@dataclass
class _Pos:
    qty: float = 0.0
    avg_price: float = 0.0


@dataclass
class Portfolio:
    cash: float
    positions: dict[str, _Pos] = field(default_factory=dict)

    def qty(self, symbol: str) -> float:
        pos = self.positions.get(symbol)
        return pos.qty if pos else 0.0

    def apply_buy(self, symbol: str, qty: float, price: float, commission: float = 0.0) -> None:
        pos = self.positions.setdefault(symbol, _Pos())
        new_qty = pos.qty + qty
        # Weighted-average cost basis.
        pos.avg_price = (pos.avg_price * pos.qty + price * qty) / new_qty if new_qty else 0.0
        pos.qty = new_qty
        self.cash -= qty * price + commission

    def apply_sell(self, symbol: str, qty: float, price: float, commission: float = 0.0) -> None:
        pos = self.positions.setdefault(symbol, _Pos())
        pos.qty -= qty
        self.cash += qty * price - commission
        if pos.qty <= 0:
            # Long-only: a fully-closed position is removed (avg cost no longer meaningful).
            self.positions.pop(symbol, None)

    def load_snapshot(self, snapshot: PortfolioSnapshot) -> None:
        """Reset live state to a recorded snapshot. Used when replaying an already-ledgered
        cycle (idempotent resume): rebuild state without re-applying the fill."""
        self.cash = snapshot.cash
        self.positions = {
            symbol: _Pos(qty=pos.qty, avg_price=pos.avg_price)
            for symbol, pos in snapshot.positions.items()
        }

    def equity(self, prices: dict[str, float]) -> float:
        """Cash plus the marked value of held positions (falls back to cost if unpriced)."""
        total = self.cash
        for symbol, pos in self.positions.items():
            total += pos.qty * prices.get(symbol, pos.avg_price)
        return total

    def snapshot(self, prices: dict[str, float]) -> PortfolioSnapshot:
        # Exact values (no rounding): a snapshot must round-trip through the ledger so an
        # idempotent re-run rebuilds identical state (see Portfolio.load_snapshot).
        return PortfolioSnapshot(
            cash=self.cash,
            equity=self.equity(prices),
            positions={
                symbol: Position(qty=pos.qty, avg_price=pos.avg_price)
                for symbol, pos in self.positions.items()
            },
        )
