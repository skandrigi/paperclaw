# Paperclaw

A multi-agent paper-trading backtest simulator.

Strategies advised by a panel of LLM agents are backtested against historical daily bars.
On each decision the active **strategy** proposes candidate trades, three **advisor agents**
(chart, news, macro) opine on each candidate, an **aggregator** combines those opinions with
the strategy signal into a final decision, a deterministic **risk manager** gates it,
**execution** simulates a fill, and every cycle is written to a **ledger** that doubles as an
audit log.

## Stack

- **Backend** — Python 3.12, FastAPI, Postgres. Market data + paper trading via Alpaca
  (`alpaca-py`). LLM agents via the Anthropic API.
- **Frontend** — Next.js (App Router) + TypeScript + Tailwind.
- **Local dev** — Docker Compose (postgres + backend + frontend).

## v1 scope

Backtest mode only, daily bars, long-only, a fixed universe of 8–10 large caps, a 2-year
window, $100k starting capital. Live paper trading, NL strategy generation, performance
attribution, and an OpenClaw control surface are deferred to later phases. The contract
already carries forward-compatible fields (e.g. `mode`) so those land without breaking changes.

## Layout

```
contract/   OpenAPI 3.1 spec — the single source of truth for the API
backend/    FastAPI app (pydantic models mirror the contract)
frontend/   Next.js app (TypeScript types generated from the contract)
```

## Quick start

```bash
cp .env.example .env      # fill in real keys
docker compose up         # boots postgres + backend + frontend
```

- Backend API docs: http://localhost:8000/docs
- Frontend: http://localhost:3000

## Contract-first rule

`contract/openapi.yaml` is the **single source of truth**. Backend pydantic models and the
frontend's generated TypeScript types both derive from it. Changing the contract is a
deliberate, announced event — never made unilaterally by one side. See `contract/README.md`
and the root `CLAUDE.md`.
