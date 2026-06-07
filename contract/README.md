# Contract

`openapi.yaml` (OpenAPI 3.1) is the **single source of truth** for the Paperclaw API.
Backend pydantic models and the frontend's generated TypeScript types both derive from it.

## Change control

Editing this file is a **deliberate, announced event** — never a unilateral change by the
backend or frontend side. The flow:

1. Propose the change and agree on it across both sides.
2. Edit `openapi.yaml`.
3. Regenerate frontend types (see below).
4. Update backend pydantic models in `backend/app/models/` to match.
5. Both sides adapt their code.

Field names are part of the contract — keep them stable and byte-for-byte identical across
the spec, backend, and frontend.

## Regenerating frontend types

The frontend generates `src/lib/api/types.ts` from this spec with
[`openapi-typescript`](https://github.com/openapi-ts/openapi-typescript). From `frontend/`:

```bash
npm run gen:types
```

That script points at `../contract/openapi.yaml` and writes `src/lib/api/types.ts`.
Never hand-edit the generated file.

## Validating the spec

```bash
npx --yes @redocly/cli@latest lint contract/openapi.yaml
```

## Schemas (v1)

`RunConfig`, `AgentOpinion`, `TradeProposal`, `AggregatedDecision`, `RiskDecision`, `Fill`,
`PortfolioSnapshot`, `LedgerEntry`, `BacktestResult`, `StrategyInfo`.

## Endpoints (v1)

| Method | Path                     | Returns                              |
|--------|--------------------------|--------------------------------------|
| GET    | `/strategies`            | `StrategyInfo[]`                     |
| POST   | `/runs`                  | `{ run_id, status }`                 |
| GET    | `/runs`                  | `{ run_id, name, status }[]`         |
| GET    | `/runs/{run_id}`         | `RunConfig` + `status`               |
| GET    | `/runs/{run_id}/result`  | `BacktestResult`                     |
| GET    | `/runs/{run_id}/ledger`  | `LedgerEntry[]` (filter `?date=&symbol=`) |
