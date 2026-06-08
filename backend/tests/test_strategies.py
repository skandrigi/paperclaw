"""Unit tests for the three v1 strategies.

Each strategy reads an AsOfMarketView (built over crafted bars) and emits TradeProposals only
for symbols with an actual signal — that selectivity is what keeps advisor calls cheap.
"""

from datetime import date

from app.data.as_of import AsOfMarketView
from app.models.schemas import StrategyConfig
from app.strategies import build_strategy, strategy_infos
from tests.fakes import DictMarketDataClient, bars_from_closes

CUTOFF = date(2023, 6, 15)


def _view(bars_by_symbol: dict[str, list[float]]) -> AsOfMarketView:
    client = DictMarketDataClient(
        bars={sym: bars_from_closes(closes, CUTOFF) for sym, closes in bars_by_symbol.items()}
    )
    return AsOfMarketView(CUTOFF, client)


# ----- registry -----


def test_registry_reports_three_strategies():
    infos = strategy_infos()
    assert {i.type for i in infos} == {"ma_crossover", "rsi_reversion", "buy_hold"}
    for info in infos:
        assert info.name and info.description and isinstance(info.param_schema, dict)


def test_build_strategy_applies_param_defaults():
    strat = build_strategy(StrategyConfig(type="ma_crossover", params={}))
    # Defaults documented in param_schema (fast=20, slow=50) must be applied.
    assert strat.fast == 20 and strat.slow == 50


# ----- ma_crossover -----


def _ma(params=None):
    return build_strategy(StrategyConfig(type="ma_crossover", params=params or {"fast": 2, "slow": 3}))


def test_ma_crossover_golden_cross_emits_buy():
    view = _view({"AAA": [10, 10, 1, 10, 10]})  # fast crosses above slow on the last day
    proposals = _ma().propose(view, ["AAA"])
    assert len(proposals) == 1
    assert proposals[0].symbol == "AAA"
    assert proposals[0].side == "buy"
    assert proposals[0].target_weight == 1.0
    assert proposals[0].source == "strategy"


def test_ma_crossover_death_cross_emits_sell():
    view = _view({"AAA": [1, 1, 10, 1, 1]})  # fast crosses below slow on the last day
    proposals = _ma().propose(view, ["AAA"])
    assert len(proposals) == 1
    assert proposals[0].side == "sell"
    assert proposals[0].target_weight == 0.0


def test_ma_crossover_no_cross_emits_nothing():
    view = _view({"AAA": [1, 2, 3, 4, 5]})  # fast stays above slow — no crossover event
    assert _ma().propose(view, ["AAA"]) == []


def test_ma_crossover_is_selective_across_universe():
    view = _view({"AAA": [10, 10, 1, 10, 10], "BBB": [1, 2, 3, 4, 5]})
    proposals = _ma().propose(view, ["AAA", "BBB"])
    assert [p.symbol for p in proposals] == ["AAA"]  # only the crossing symbol


def test_ma_crossover_target_weight_is_equal_weight():
    view = _view({"AAA": [10, 10, 1, 10, 10], "BBB": [10, 10, 1, 10, 10]})
    proposals = _ma().propose(view, ["AAA", "BBB"])
    assert all(p.target_weight == 0.5 for p in proposals)  # 1 / len(universe)


def test_ma_crossover_insufficient_history_emits_nothing():
    view = _view({"AAA": [10, 10]})  # fewer than slow + 1 bars
    assert _ma().propose(view, ["AAA"]) == []


# ----- rsi_reversion -----


def _rsi(params=None):
    return build_strategy(
        StrategyConfig(type="rsi_reversion", params=params or {"period": 5, "oversold": 30, "overbought": 70})
    )


def test_rsi_reversion_oversold_emits_buy():
    view = _view({"AAA": [100, 95, 90, 85, 80, 75, 70]})  # monotonic decline -> RSI ~ 0
    proposals = _rsi().propose(view, ["AAA"])
    assert len(proposals) == 1 and proposals[0].side == "buy"


def test_rsi_reversion_overbought_emits_sell():
    view = _view({"AAA": [70, 75, 80, 85, 90, 95, 100]})  # monotonic rise -> RSI ~ 100
    proposals = _rsi().propose(view, ["AAA"])
    assert len(proposals) == 1 and proposals[0].side == "sell"


def test_rsi_reversion_neutral_emits_nothing():
    view = _view({"AAA": [50, 50, 50, 50, 50, 50, 50]})  # flat -> RSI neutral
    assert _rsi().propose(view, ["AAA"]) == []


# ----- buy_hold -----


def test_buy_hold_allocates_equal_weight_on_first_day_then_holds():
    strat = build_strategy(StrategyConfig(type="buy_hold", params={}))
    view = _view({"AAA": [10, 11], "BBB": [10, 11]})
    first = strat.propose(view, ["AAA", "BBB"])
    assert {p.symbol for p in first} == {"AAA", "BBB"}
    assert all(p.side == "buy" and p.target_weight == 0.5 for p in first)
    # Subsequent days: holds, no new proposals.
    assert strat.propose(view, ["AAA", "BBB"]) == []
