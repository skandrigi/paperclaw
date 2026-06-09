"""Unit tests for the natural-language (declarative) strategy interpreter.

nl_generated runs a model-FILLED declarative spec — never model-generated code. The interpreter
is pure and deterministic: it reads only as-of market data and evaluates the spec's conditions.
These tests cover the two non-negotiables (as-of discipline, malformed-spec rejection) plus the
condition/operator/combine semantics.
"""

from datetime import date, timedelta

import pytest
from pydantic import ValidationError

from app.data.as_of import AsOfMarketView, AsOfViolation
from app.models.schemas import StrategyConfig
from app.strategies import build_strategy, strategy_infos
from tests.fakes import (
    DictMarketDataClient,
    LeakyMarketDataClient,
    bars_from_closes,
    make_bar,
)

CUTOFF = date(2023, 6, 15)


def _view(bars_by_symbol: dict[str, list[float]]) -> AsOfMarketView:
    client = DictMarketDataClient(
        bars={sym: bars_from_closes(closes, CUTOFF) for sym, closes in bars_by_symbol.items()}
    )
    return AsOfMarketView(CUTOFF, client)


def _nl(spec: dict):
    return build_strategy(StrategyConfig(type="nl_generated", params=spec))


def _spec(conditions, *, combine="all", side="buy", target_weight=0.2):
    return {
        "conditions": conditions,
        "combine": combine,
        "side": side,
        "target_weight": target_weight,
    }


# ----- registry: buildable, but not surfaced in the picker list -----


def test_nl_generated_is_buildable_but_not_listed():
    assert "nl_generated" not in {i.type for i in strategy_infos()}
    strat = _nl(_spec([{"indicator": "price", "operator": "gt", "threshold": 1}]))
    assert strat.type == "nl_generated"


# ----- as-of discipline (correctness invariant #1) -----


def test_nl_generated_obeys_as_of_guard():
    """A leaky client returns a future-dated bar; because the interpreter reads through the
    AsOfMarketView, the guard hard-fails rather than letting tomorrow's data into the signal."""
    bars = bars_from_closes([10, 11, 12, 13, 14], CUTOFF)
    bars.append(make_bar(CUTOFF + timedelta(days=1), 99))
    view = AsOfMarketView(CUTOFF, LeakyMarketDataClient(bars={"AAA": bars}))
    strat = _nl(_spec([{"indicator": "price", "operator": "gt", "threshold": 1}]))
    with pytest.raises(AsOfViolation):
        strat.propose(view, ["AAA"])


# ----- malformed-spec rejection (validate enums + ranges before it can run) -----


@pytest.mark.parametrize(
    "bad",
    [
        # empty conditions
        _spec([]),
        # indicator that needs a period has none
        _spec([{"indicator": "rsi", "operator": "lt", "threshold": 30}]),
        _spec([{"indicator": "sma", "operator": "gt", "threshold": 1}]),
        # price/volume must NOT carry a period
        _spec([{"indicator": "price", "period": 5, "operator": "gt", "threshold": 1}]),
        # period below 1
        _spec([{"indicator": "sma", "period": 0, "operator": "gt", "threshold": 1}]),
        # target_weight out of [0, 1]
        _spec([{"indicator": "sma", "period": 20, "operator": "gt", "threshold": 1}], target_weight=1.5),
        _spec([{"indicator": "sma", "period": 20, "operator": "gt", "threshold": 1}], target_weight=-0.1),
        # bad enums
        _spec([{"indicator": "macd", "period": 5, "operator": "gt", "threshold": 1}]),
        _spec([{"indicator": "sma", "period": 5, "operator": "between", "threshold": 1}]),
        _spec([{"indicator": "sma", "period": 5, "operator": "gt", "threshold": 1}], combine="both"),
        _spec([{"indicator": "sma", "period": 5, "operator": "gt", "threshold": 1}], side="hold"),
        # extra/unknown key (closed schema)
        _spec([{"indicator": "price", "operator": "gt", "threshold": 1, "bogus": 1}]),
    ],
)
def test_malformed_spec_is_rejected(bad):
    with pytest.raises((ValidationError, ValueError)):
        _nl(bad)


# ----- point-in-time operators: gt / lt across the five indicators -----


def test_price_gt_emits_buy_when_above_threshold():
    view = _view({"AAA": [1, 2, 3, 4, 5]})  # last close 5
    proposals = _nl(_spec([{"indicator": "price", "operator": "gt", "threshold": 4}], target_weight=0.3)).propose(
        view, ["AAA"]
    )
    assert len(proposals) == 1
    p = proposals[0]
    assert p.symbol == "AAA" and p.side == "buy" and p.target_weight == 0.3 and p.source == "strategy"


def test_price_gt_no_emit_when_below_threshold():
    view = _view({"AAA": [5, 4, 3, 2, 1]})  # last close 1
    assert _nl(_spec([{"indicator": "price", "operator": "gt", "threshold": 4}])).propose(view, ["AAA"]) == []


def test_sma_lt_emits_buy():
    view = _view({"AAA": [10, 10, 10, 10, 2]})  # sma(3) of last 3 = 7.33 < 8
    assert len(_nl(_spec([{"indicator": "sma", "period": 3, "operator": "lt", "threshold": 8}])).propose(view, ["AAA"])) == 1


def test_ema_gt_emits_buy():
    view = _view({"AAA": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]})  # rising; ema(3) well above 5
    assert len(_nl(_spec([{"indicator": "ema", "period": 3, "operator": "gt", "threshold": 5}])).propose(view, ["AAA"])) == 1


def test_rsi_lt_emits_buy_when_oversold():
    view = _view({"AAA": [100, 95, 90, 85, 80, 75, 70]})  # monotonic decline -> RSI ~ 0
    proposals = _nl(_spec([{"indicator": "rsi", "period": 5, "operator": "lt", "threshold": 30}])).propose(view, ["AAA"])
    assert len(proposals) == 1 and proposals[0].side == "buy"


def test_volume_gt_emits_buy():
    view = _view({"AAA": [1, 2, 3]})  # default bar volume is 1000
    assert len(_nl(_spec([{"indicator": "volume", "operator": "gt", "threshold": 500}])).propose(view, ["AAA"])) == 1


# ----- combine semantics -----


def test_combine_all_requires_every_condition():
    # price > 4 holds (last 7) but rsi < 30 fails (rising series) -> ALL fails
    view = _view({"AAA": [1, 2, 3, 4, 5, 6, 7]})
    spec = _spec(
        [
            {"indicator": "price", "operator": "gt", "threshold": 4},
            {"indicator": "rsi", "period": 5, "operator": "lt", "threshold": 30},
        ],
        combine="all",
    )
    assert _nl(spec).propose(view, ["AAA"]) == []


def test_combine_any_fires_on_a_single_condition():
    view = _view({"AAA": [1, 2, 3, 4, 5, 6, 7]})  # price > 4 holds
    spec = _spec(
        [
            {"indicator": "price", "operator": "gt", "threshold": 4},
            {"indicator": "rsi", "period": 5, "operator": "lt", "threshold": 30},
        ],
        combine="any",
    )
    assert len(_nl(spec).propose(view, ["AAA"])) == 1


# ----- edge operators: cross_above / cross_below fire only on the crossing bar -----


def test_cross_above_fires_only_on_the_crossing_bar():
    spec = _spec([{"indicator": "price", "operator": "cross_above", "threshold": 50}])
    crossing = _view({"AAA": [10, 20, 30, 48, 55]})  # prev 48 <= 50, cur 55 > 50 -> fires
    assert len(_nl(spec).propose(crossing, ["AAA"])) == 1
    already_above = _view({"AAA": [10, 55, 56, 57, 58]})  # prev 57 already > 50 -> no edge
    assert _nl(spec).propose(already_above, ["AAA"]) == []


def test_cross_below_fires_only_on_the_crossing_bar():
    spec = _spec([{"indicator": "price", "operator": "cross_below", "threshold": 50}])
    crossing = _view({"AAA": [90, 80, 70, 52, 45]})  # prev 52 >= 50, cur 45 < 50 -> fires
    assert len(_nl(spec).propose(crossing, ["AAA"])) == 1


# ----- side, selectivity, history -----


def test_sell_side_uses_zero_target_weight():
    view = _view({"AAA": [1, 2, 3, 4, 5]})
    spec = _spec([{"indicator": "price", "operator": "gt", "threshold": 4}], side="sell", target_weight=0.3)
    proposals = _nl(spec).propose(view, ["AAA"])
    assert len(proposals) == 1 and proposals[0].side == "sell" and proposals[0].target_weight == 0.0


def test_selective_across_universe():
    view = _view({"AAA": [1, 2, 3, 4, 5], "BBB": [5, 4, 3, 2, 1]})  # only AAA's last close > 4
    spec = _spec([{"indicator": "price", "operator": "gt", "threshold": 4}])
    assert [p.symbol for p in _nl(spec).propose(view, ["AAA", "BBB"])] == ["AAA"]


def test_insufficient_history_emits_nothing():
    view = _view({"AAA": [5]})  # one bar; rsi(14) cannot be computed
    spec = _spec([{"indicator": "rsi", "period": 14, "operator": "lt", "threshold": 30}])
    assert _nl(spec).propose(view, ["AAA"]) == []
