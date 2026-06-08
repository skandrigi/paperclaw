"""Unit tests for the decision pipeline: aggregator, risk manager, execution.

Each piece is deterministic given its inputs (no I/O, no model calls)."""

from datetime import date, datetime, timezone

from app.engine.aggregator import aggregate
from app.engine.execution import execute
from app.engine.portfolio import Portfolio
from app.engine.risk_manager import assess_risk
from app.models.schemas import AggregatorConfig, AgentOpinion, RiskConfig, TradeProposal

AS_OF = date(2023, 6, 15)


def _opinion(agent, stance, confidence) -> AgentOpinion:
    return AgentOpinion(
        agent=agent,
        symbol="AAA",
        as_of_date=AS_OF,
        stance=stance,
        confidence=confidence,
        rationale="r",
        inputs_hash="sha256:x",
    )


def _buy_signal(weight=0.5) -> TradeProposal:
    return TradeProposal(symbol="AAA", side="buy", target_weight=weight, reason="strategy buy")


def _agg(weights=None):
    return AggregatorConfig(type="weighted_vote", weights=weights)


# ----- aggregator -----


def test_aggregate_buy_confirmed_by_opinions():
    decision = aggregate(
        _agg({"chart": 0.5, "news": 0.3, "macro": 0.2}),
        _buy_signal(),
        [_opinion("chart", "buy", 0.8), _opinion("macro", "buy", 0.6), _opinion("news", "hold", 0.5)],
        equity=100_000,
        price=100.0,
        current_qty=0,
    )
    assert decision.symbol == "AAA"
    assert decision.side == "buy"
    assert decision.confidence > 0
    # target 0.5 * 100k / 100 = 500 shares desired, none held yet
    assert decision.size == 500
    assert decision.strategy_signal is not None
    assert len(decision.contributing_opinions) == 3


def test_aggregate_conflicting_votes_resolve_to_hold():
    decision = aggregate(
        _agg({"chart": 1.0}),
        _buy_signal(),
        [_opinion("chart", "sell", 1.0)],  # exactly cancels the strategy's buy
        equity=100_000,
        price=100.0,
        current_qty=0,
    )
    assert decision.side == "hold"
    assert decision.size == 0


def test_aggregate_is_deterministic():
    args = (_agg({"chart": 0.5}), _buy_signal(), [_opinion("chart", "buy", 0.7)])
    kwargs = dict(equity=100_000, price=100.0, current_qty=0)
    assert aggregate(*args, **kwargs) == aggregate(*args, **kwargs)


def test_aggregate_buy_size_is_delta_to_target():
    decision = aggregate(
        _agg(), _buy_signal(weight=0.5), [_opinion("chart", "buy", 0.9)],
        equity=100_000, price=100.0, current_qty=300,
    )
    # desired 500, already hold 300 -> trade 200
    assert decision.size == 200


# ----- risk manager -----


def _risk(max_pos=0.2, max_dd=0.25, long_only=True):
    return RiskConfig(max_position_pct=max_pos, max_drawdown_pct=max_dd, long_only=long_only)


def test_risk_caps_buy_to_max_position_pct():
    decision = aggregate(_agg(), _buy_signal(0.5), [_opinion("chart", "buy", 0.9)],
                         equity=100_000, price=100.0, current_qty=0)
    rd = assess_risk(decision, _risk(max_pos=0.2), equity=100_000, price=100.0,
                     current_qty=0, peak_equity=100_000)
    assert rd.approved and not rd.vetoed
    assert rd.adjusted_size == 200  # 0.2 * 100k / 100


def test_risk_long_only_vetoes_short():
    decision = aggregate(_agg(), TradeProposal(symbol="AAA", side="sell", target_weight=0.0, reason="x"),
                         [_opinion("chart", "sell", 0.9)], equity=100_000, price=100.0, current_qty=0)
    rd = assess_risk(decision, _risk(long_only=True), equity=100_000, price=100.0,
                     current_qty=0, peak_equity=100_000)
    assert rd.vetoed and not rd.approved
    assert rd.adjusted_size == 0


def test_risk_drawdown_halt_blocks_buys():
    decision = aggregate(_agg(), _buy_signal(0.5), [_opinion("chart", "buy", 0.9)],
                         equity=70_000, price=100.0, current_qty=0)
    rd = assess_risk(decision, _risk(max_dd=0.25), equity=70_000, price=100.0,
                     current_qty=0, peak_equity=100_000)  # drawdown 30% > 25%
    assert rd.vetoed and not rd.approved


def test_risk_drawdown_halt_allows_flattening_sell():
    decision = aggregate(_agg(), TradeProposal(symbol="AAA", side="sell", target_weight=0.0, reason="x"),
                         [_opinion("chart", "sell", 0.9)], equity=70_000, price=100.0, current_qty=100)
    rd = assess_risk(decision, _risk(max_dd=0.25), equity=70_000, price=100.0,
                     current_qty=100, peak_equity=100_000)
    assert rd.approved and rd.adjusted_size == 100  # sell to flatten the long


# ----- execution -----


def test_execute_buy_fills_at_next_open_with_slippage():
    pf = Portfolio(cash=100_000.0)
    decision = aggregate(_agg(), _buy_signal(0.5), [_opinion("chart", "buy", 0.9)],
                         equity=100_000, price=100.0, current_qty=0)
    rd = assess_risk(decision, _risk(max_pos=0.2), equity=100_000, price=100.0,
                     current_qty=0, peak_equity=100_000)
    ts = datetime(2023, 6, 16, 13, 30, tzinfo=timezone.utc)  # next trading day's open
    fill = execute(decision, rd, reference_price=100.0, timestamp=ts, portfolio=pf)
    assert fill is not None
    assert fill.side == "buy"
    assert fill.qty == 200
    assert fill.price > 100.0  # buys pay slippage
    assert fill.slippage > 0
    assert pf.positions["AAA"].qty == 200
    assert pf.cash == 100_000.0 - fill.qty * fill.price - fill.commission


def test_execute_vetoed_decision_does_not_trade():
    pf = Portfolio(cash=100_000.0)
    decision = aggregate(_agg(), TradeProposal(symbol="AAA", side="sell", target_weight=0.0, reason="x"),
                         [_opinion("chart", "sell", 0.9)], equity=100_000, price=100.0, current_qty=0)
    rd = assess_risk(decision, _risk(long_only=True), equity=100_000, price=100.0,
                     current_qty=0, peak_equity=100_000)
    fill = execute(decision, rd, reference_price=100.0,
                   timestamp=datetime(2023, 6, 16, tzinfo=timezone.utc), portfolio=pf)
    assert fill is None
    assert pf.cash == 100_000.0
    assert "AAA" not in pf.positions


def test_execute_sell_reduces_position_and_adds_cash():
    pf = Portfolio(cash=0.0)
    pf.apply_buy("AAA", qty=100, price=100.0)  # hold 100 @ 100
    decision = aggregate(_agg(), TradeProposal(symbol="AAA", side="sell", target_weight=0.0, reason="x"),
                         [_opinion("chart", "sell", 0.9)], equity=10_000, price=110.0, current_qty=100)
    rd = assess_risk(decision, _risk(long_only=True), equity=10_000, price=110.0,
                     current_qty=100, peak_equity=10_000)
    fill = execute(decision, rd, reference_price=110.0,
                   timestamp=datetime(2023, 6, 16, tzinfo=timezone.utc), portfolio=pf)
    assert fill is not None and fill.side == "sell" and fill.qty == 100
    assert fill.price < 110.0  # sells give up slippage
    assert pf.positions.get("AAA", None) is None or pf.positions["AAA"].qty == 0
    assert pf.cash > 0
