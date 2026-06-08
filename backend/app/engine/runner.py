"""Backtest runner: drive the decision cycle across a run's date range.

Per trading day D in [start, end]:
    AsOfMarketView(D)  ->  strategy candidates  ->  advisors opine (cached, candidates only)
    ->  aggregate  ->  risk-gate  ->  execute (fill at D+1 open)  ->  write ledger
    ->  mark the portfolio at D's close and record an equity point.

At the end, compute metrics and persist the BacktestResult on the Run row.

Data efficiency: bars (and news, if a news advisor is enabled) are fetched ONCE per symbol for
the whole window and served from an in-memory PanelMarketDataClient — so the per-day as-of views
make no further vendor calls.

Idempotency / resume (invariant #3): if a cycle was already ledgered, we rebuild the live
portfolio from its stored snapshot instead of re-running it — so a re-run reproduces the same
ledger and the same equity curve without double-applying any fill.
"""

from __future__ import annotations

from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.agents import build_agent
from app.agents.base import LlmClient, OpinionCache
from app.agents.cache import DbOpinionCache
from app.data.as_of import MACRO_PROXY_SYMBOLS, AsOfMarketView, MarketDataClient
from app.data.panel import PanelMarketDataClient
from app.data.types import Bar, NewsArticle
from app.db.models import Run
from app.engine.cycle import run_cycle
from app.engine.ledger import get_ledger_entry, ledger_exists
from app.engine.metrics import compute_metrics
from app.engine.portfolio import Portfolio
from app.models.schemas import (
    BacktestResult,
    EquityPoint,
    Fill,
    RunConfigCreate,
)
from app.strategies import build_strategy

# Calendar warmup so the as-of window contains enough history for slow indicators (e.g. MA-50).
_WARMUP_DAYS = 200


def run_backtest(
    session: Session,
    run_id: UUID,
    config: RunConfigCreate,
    *,
    market_client: MarketDataClient | None = None,
    llm: LlmClient | None = None,
    cache: OpinionCache | None = None,
) -> BacktestResult:
    if market_client is None:  # pragma: no cover - real path needs Alpaca creds
        from app.data.alpaca_client import get_market_data_client

        market_client = get_market_data_client()
    if llm is None:  # pragma: no cover - real path needs Ollama
        from app.agents.ollama_client import get_llm

        llm = get_llm()
    cache = cache if cache is not None else DbOpinionCache(session)

    universe = config.universe
    needs_news = "news" in config.advisors_enabled
    needs_macro = "macro" in config.advisors_enabled

    # --- one-shot data fetch -> in-memory panels ---
    wide_start = config.start_date - timedelta(days=_WARMUP_DAYS)
    end_buffer = config.end_date + timedelta(days=7)  # room for the last day's next-open fill
    # The macro advisor reads proxy ETFs (SPY/IEF/sectors) that are NOT in the trading universe;
    # fetch their bars into the panel too, or macro_series() is served empty (all-zero) data.
    data_symbols = list(universe) + ([s for s in MACRO_PROXY_SYMBOLS] if needs_macro else [])
    bars_panel: dict[str, list[Bar]] = {
        sym: market_client.get_daily_bars(sym, wide_start, end_buffer) for sym in data_symbols
    }
    news_panel: dict[str, list[NewsArticle]] = (
        {sym: market_client.get_news(sym, wide_start, config.end_date) for sym in universe}
        if needs_news
        else {}
    )
    panel_client = PanelMarketDataClient(bars=bars_panel, news=news_panel)

    # Price index for fills/marks and the trading calendar — universe symbols only (the macro
    # proxy ETFs are reference data, never traded or marked).
    price_index: dict[str, dict[date, Bar]] = {
        sym: {b.timestamp.date(): b for b in bars_panel[sym]} for sym in universe
    }
    all_days = sorted({d for index in price_index.values() for d in index})
    next_of = {d: all_days[i + 1] for i, d in enumerate(all_days[:-1])}
    decision_days = [d for d in all_days if config.start_date <= d <= config.end_date]

    # --- engine setup ---
    strategy = build_strategy(config.strategy)
    agents = [build_agent(name, llm, cache) for name in config.advisors_enabled]
    portfolio = Portfolio(cash=config.starting_capital)
    peak_equity = config.starting_capital
    fills: list[Fill] = []
    equity_curve: list[EquityPoint] = []

    for d in decision_days:
        closes = {sym: price_index[sym][d].close for sym in universe if d in price_index[sym]}
        next_day = next_of.get(d)

        view = AsOfMarketView(d, panel_client)
        candidates = strategy.propose(view, universe)

        for candidate in candidates:
            symbol = candidate.symbol

            # Idempotent resume: replay a recorded cycle from its snapshot, no re-execution.
            if ledger_exists(session, run_id, d, symbol):
                entry = get_ledger_entry(session, run_id, d, symbol)
                portfolio.load_snapshot(entry.portfolio)
                if entry.fill is not None:
                    fills.append(entry.fill)
                continue

            # Need next-day open to fill; skip if unavailable (e.g. last day / data gap).
            if next_day is None or next_day not in price_index.get(symbol, {}):
                continue
            next_bar = price_index[symbol][next_day]

            opinions = [agent.opine(view, candidate) for agent in agents]
            result = run_cycle(
                session,
                run_id=run_id,
                sim_date=d,
                candidate=candidate,
                opinions=opinions,
                portfolio=portfolio,
                risk=config.risk,
                aggregator=config.aggregator,
                fill_price=next_bar.open,
                fill_timestamp=next_bar.timestamp,
                peak_equity=peak_equity,
                mark_prices=closes,
            )
            if result.entry.fill is not None:
                fills.append(result.entry.fill)

        equity = portfolio.equity(closes)
        peak_equity = max(peak_equity, equity)
        equity_curve.append(EquityPoint(date=d, equity=round(equity, 6)))

    metrics = compute_metrics(equity_curve, fills, config.starting_capital)
    result = BacktestResult(
        run_id=run_id, equity_curve=equity_curve, metrics=metrics, status="done"
    )

    run = session.get(Run, run_id)
    if run is not None:
        run.result = result.model_dump(mode="json")
        run.status = "done"
        session.commit()

    return result
