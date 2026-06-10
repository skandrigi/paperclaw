# Paperclaw

Paperclaw is a multi-agent paper-trading backtest simulator that runs entirely on your machine.
On every decision, a trading strategy proposes candidate trades, three local-LLM advisor agents
(chart, news, macro) each return a stance with a confidence and a one-sentence rationale, a
weighted-vote aggregator combines those opinions with the strategy signal, a deterministic risk
gate approves, resizes, or vetoes the result, and a simulated execution fills it at the next
day's open. Every step of that chain is written to an auditable ledger, so for any single trade
you can see exactly what each agent said, where they disagreed, and why the final decision came
out the way it did. The agents run on a local Ollama model; no external LLM API is involved.

## Architecture

One decision cycle, per strategy-proposed candidate per trading day:

```mermaid
flowchart LR
    A["As-of market view<br/>(cutoff = sim date)"] --> B["Strategy<br/>candidates"]
    B --> C["Advisor panel<br/>chart · news · macro"]
    C --> D["Aggregator<br/>(weighted vote)"]
    D --> E["Risk gate<br/>(deterministic)"]
    E --> F["Execution<br/>(fill at next open)"]
    F --> G["Ledger entry"]
```

The backtest runner (`backend/app/engine/runner.py`) walks the run's date range. For each
trading day D it builds an `AsOfMarketView` with cutoff D, asks the strategy for candidates,
and runs one cycle per candidate. The advisors only ever see candidates the strategy proposed,
never the whole universe, and their responses are cached so repeated inputs never re-hit the
model. The aggregator scores buy/hold/sell as +1/0/-1, weights each opinion by its configured
weight times the model's confidence, adds the strategy as a fixed-weight vote, and reads the
sign of the average (a small dead-band resolves to hold). The risk gate is a pure function over
the decision and portfolio state. Execution fills at the next trading day's open with a slippage
assumption that always moves against you. The full chain for each cycle, strategy signal,
all three opinions, aggregated decision, risk verdict, fill, and a portfolio snapshot, is
persisted as one ledger entry.

Market data (daily bars and news headlines) comes from Alpaca's paper-trading API and is fetched
once per symbol for the whole window, then served from an in-memory panel, so the per-day as-of
views make no further vendor calls.

The pieces:

- `contract/openapi.yaml` is the single source of truth for the API (OpenAPI 3.1). Backend
  pydantic models mirror it; the frontend's TypeScript types are generated from it with
  `openapi-typescript` and never hand-edited.
- `backend/` is FastAPI + SQLAlchemy 2 + Alembic. SQLite is the local default; the same engine
  setup supports Postgres (used by the Docker Compose stack). Market data via `alpaca-py`,
  agents via the `ollama` client in structured-output mode at temperature 0.
- `frontend/` is Next.js (App Router) + TypeScript + Tailwind, with Recharts for the equity
  curve. It has a run-builder form, a results dashboard, and a per-trade decision inspector
  that lays out the whole signal-to-fill chain for one ledger entry.

Three predefined strategies ship in v1 (moving-average crossover, RSI mean reversion, and a
buy-and-hold benchmark), plus natural-language strategies described below.

## Design and correctness

This is the part of the project that took the most care. A backtest with a subtle lookahead leak
or a double-applied fill produces numbers that look great and mean nothing, so the invariants
below are enforced in code and covered by tests, not just intended.

### As-of discipline (no lookahead)

`AsOfMarketView` (`backend/app/data/as_of.py`) is the only way strategies and agents read market
data during a backtest. It is constructed with a cutoff date and enforces the cutoff twice:
every request to the data client ends at the cutoff (it never asks the vendor for the future),
and every returned bar or article is checked again, raising `AsOfViolation` if anything is dated
past the cutoff. That second check is defence in depth against an off-by-one in the request
window or a vendor quirk. Removing either guard makes the as-of tests fail, which is the point.

Signals are computed from data as known at the close of day D, and the fill happens at day D+1's
open. The view never returns a price from after D, so a strategy cannot trade on the price it
fills at.

### Per-agent backtest fidelity (honestly stated)

The three advisors are not equally clean in a backtest, and it is worth being precise about it:

- **Chart** is fully clean. It sees only numeric indicators (SMA, RSI, recent returns) computed
  from as-of bars. There is nothing in its inputs a model could use to recognize a historical
  date and recall what happened next.
- **News** is best-effort. It sees only point-in-time headlines from Alpaca dated on or before
  the cutoff, and the prompt forbids using knowledge of later events. But headlines name real
  companies and real events, so a model that recognizes them could in principle lean on its
  training data. The data layer guarantees no future article reaches the model; it cannot
  guarantee the model has no memory of the era.
- **Macro** is deliberately restricted to a numeric as-of series: an annualized volatility proxy
  from SPY returns, the IEF close as a rates level, and trailing sector-ETF returns. No dates,
  no text, no named events, so there is no hook for hindsight even in principle.

### Idempotent ledger

A ledger entry is unique on `(run_id, sim_date, symbol)`, backed by a database unique
constraint. The decision cycle checks the ledger before touching the portfolio, so re-running a
cycle that was already recorded is a true no-op rather than a second fill, and a duplicate
insert that loses a race is rolled back as a no-op. On resume, the runner rebuilds the live
portfolio from the stored snapshots instead of re-executing, so an interrupted run picks up
where it left off and reproduces the same ledger and equity curve.

### Deterministic replay (the opinion cache)

Every advisor call is keyed by an `inputs_hash`: a SHA-256 over the agent name, symbol, as-of
date, and a canonical serialization of exactly the inputs the agent saw. Opinions are cached in
the database by that hash, and Ollama is called in structured-output mode at temperature 0. The
result is that re-running a backtest replays the recorded opinions without touching the model at
all, and two runs over the same data make the same decisions. The cache is also what keeps runs
affordable: agents only run on strategy-proposed candidates, and only on inputs they have not
seen before.

### Deterministic risk gate

The risk gate (`backend/app/engine/risk_manager.py`) is a pure function with three rules applied
in order: long-only (a sell without a covering long is a vetoed short attempt), a drawdown halt
(once drawdown from the equity peak breaches the configured maximum, new buys are blocked but
sells still pass so positions can be flattened), and a per-position cap (buys are resized so the
position stays within its share of equity). Every verdict, including vetoes and resizes, is
recorded in the ledger with a human-readable reason. No model is involved anywhere in risk.

### No model-generated code, ever

Natural-language strategies do not work by asking a model to write code. The model's only job is
to fill a fixed, declarative `StrategySpec` schema (indicators, comparison operators, numeric
thresholds, a combine mode, a side, a target weight), which is strictly validated before
anything can run. A small deterministic interpreter in the engine evaluates the validated spec,
reading data only through the same as-of view as every other strategy. Nothing the model
produces is compiled, eval'd, or executed.

## Natural-language strategies

You can describe a strategy in plain English instead of picking a predefined one. The run form
has a builder where you type something like "buy when the 14-day RSI drops below 30, sell when
it goes above 70" and get back a spec you can read before running it.

Under the hood, `POST /strategies/generate` hands the description to the local model with the
`StrategySpec` JSON schema as a structured-output constraint. The model can only fill in the
schema's fields: a list of conditions (one indicator from sma/ema/rsi/price/volume, an operator
from gt/lt/cross_above/cross_below, a numeric threshold), whether to combine them with AND or
OR, a side, and a target weight. The raw output is strict-validated by pydantic (unknown keys
rejected, value ranges enforced, periods required exactly where they make sense). If validation
fails, the error is fed back to the model for one corrective retry; if that fails too, the
endpoint returns a 422 rather than running anything questionable.

The validated spec then runs as a strategy of type `nl_generated` through the exact same
pipeline as the predefined ones: same as-of view, same advisor panel, same risk gate, same
ledger. Generation results are cached by a normalized-description key, so re-asking the same
thing does not re-hit the slow local model.

## Running it locally

Everything runs on your machine. You need:

- Python 3.12 and Node 18+.
- An [Alpaca](https://alpaca.markets) account with paper-trading API keys (free; used for
  historical bars and news only, no orders are ever placed).
- [Ollama](https://ollama.com) running locally with a model pulled, for example
  `ollama pull qwen2.5:1.5b`.

Configure the environment once at the repo root:

```bash
cp .env.example .env   # then fill in your Alpaca keys
```

The defaults in `.env.example` are the local setup: SQLite for the database
(`sqlite:///./paperclaw.db`) and Ollama at `http://localhost:11434`. No external LLM API key
exists anywhere in the stack.

Backend, from `backend/`:

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
set -a; source ../.env; set +a    # export the root .env into the shell
alembic upgrade head              # creates the SQLite schema
uvicorn app.main:app --reload --port 8000
```

The `set -a; source ../.env; set +a` line matters: the backend reads configuration from
environment variables (pydantic-settings), and the shared `.env` lives at the repo root, so
export it before starting the server. API docs are at http://localhost:8000/docs once it's up.

Frontend, from `frontend/`:

```bash
cd frontend
npm install
npm run dev
```

In `frontend/.env.local`, set `NEXT_PUBLIC_USE_MOCKS=false` and
`NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` to talk to the real backend (the
`.env.example` there defaults to contract-derived mocks, which is useful for UI work without a
backend). The app is at http://localhost:3000.

Backend tests run with `pytest` from `backend/` (with the venv active). The suite uses fake
market data and a fake LLM, so it needs neither Alpaca keys nor Ollama; the two integration
tests that exercise a real Ollama auto-skip when it is not reachable.

There is also a `docker-compose.yml` that boots Postgres, the backend, and the frontend
together; point `DATABASE_URL` at the Postgres URL in `.env` if you use it.

## Screenshots

The results dashboard, with the metric strip and equity curve for a finished run:

![Results dashboard](docs/screenshots/results-dashboard.png)

The decision inspector is the heart of the product: select any ledger row and the whole chain
for that one trade expands on the right.

![Ledger and decision inspector](docs/screenshots/decision-inspector.png)

Here is that inspector panel close up, on a trade where the advisors disagree. The strategy
(a natural-language spec, "RSI(14) crosses above 50") proposed a buy on AAPL. Chart and macro
agreed (80% each), but news pushed back (sell, 10% confidence, "the headlines do not contain
any information that would suggest a particular sentiment"). The weighted vote came out buy at
score +0.96, the risk gate approved it within limits, and execution filled 78 shares at the
next open. Every number, including the inputs hash behind each opinion, is read straight from
the persisted ledger entry:

![Decision inspector detail](docs/screenshots/decision-inspector-detail.png)

All three were captured from a live local run. To re-capture after UI changes, run the backend
and frontend, open a finished run, and screenshot `/runs/<run_id>/results` and
`/runs/<run_id>/ledger` (pick a ledger row where the advisor stances differ).

## Limitations

Worth stating plainly:

- **Metrics on short windows are not meaningful.** The dashboard above shows a Sharpe of 5.35
  on roughly a month of trading days. That is a small-sample artifact, not skill: annualizing
  the mean/stdev of ~20 daily returns inflates Sharpe wildly, and win rate over a handful of
  round-trips is noise. The metrics code is correct; the inputs are too short for the numbers
  to generalize. Treat local runs as pipeline demonstrations, not strategy evaluations.
- **The local model is small.** The default `qwen2.5:1.5b` keeps everything runnable on a
  laptop, but a 1.5B model is weak at structured output and shallow at reasoning. The system
  is built around that: structured-output mode constrains the shape, strict validation plus one
  retry catches garbage, and failures are typed errors rather than silent acceptance. A larger
  Ollama model (set `OLLAMA_MODEL`) gives noticeably better rationales and fewer retries.
- **News and macro fidelity caveats** are described in the design section above: news is
  best-effort point-in-time (the model could in principle recognize historical events from
  training), and macro avoids the problem by being numeric-only. Chart is the only advisor
  whose backtest fidelity is airtight.
- **The simulation is simple by design.** Daily bars only, long-only, fills at next open with
  a flat 5 bps slippage assumption and zero commission, no shorting, no intraday anything.

## OpenClaw integration

There is an OpenClaw control surface for Paperclaw under
[`integrations/openclaw/`](integrations/openclaw/paperclaw/SKILL.md): a skill that drives this
same local API from plain English, so you can ask it to run a backtest, report the metrics, and
explain why any trade bought or sold, all in conversation. It is owned and documented in that
subtree; see its `SKILL.md` for setup and commands.
