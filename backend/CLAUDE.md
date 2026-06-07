# Backend conventions

FastAPI app for Paperclaw. Python 3.12.

## Contract-first

`../contract/openapi.yaml` is the **single source of truth**. Pydantic models in
`app/models/` mirror it exactly — same schema names, same field names, same enums. If you
need to change a field, change the contract first (a deliberate, announced, cross-side event
— never unilateral). See the root `CLAUDE.md`.

## Layout

```
app/
  main.py            FastAPI app; wires routers; serves /docs
  api/               one router module per resource (strategies, runs)
  models/            pydantic schemas mirroring the contract
  core/config.py     env config (Alpaca, Anthropic, DATABASE_URL)
```

## Conventions

- Plain, conventional FastAPI. No clever abstractions. Small files, clear names.
- One router module per resource. Routers are wired in `main.py`.
- Pydantic models are the request/response types; they must validate against the contract.
- Config is read once via `app/core/config.py` (pydantic-settings), never `os.getenv`
  scattered through the code.

## Phase status

Scaffold phase: **stubs only, no business logic.** Every endpoint exists and returns
hardcoded schema-valid mock data. Business logic (strategies, agents, aggregator, risk,
execution, ledger, Postgres) lands in later phases.

## Correctness invariants to honor later (TODO markers in the stubs)

1. **As-of discipline** — agents never receive data dated after `LedgerEntry.sim_date`;
   the data layer enforces a hard cutoff and a test fails if violated.
2. **Idempotency** — a `LedgerEntry` for the same `(run_id, sim_date, symbol)` written twice
   must not double-apply a fill; back it with a unique constraint.
3. **Selective + cached agent calls** — agents run only on strategy-proposed candidates and
   responses are cached by `inputs_hash`.
