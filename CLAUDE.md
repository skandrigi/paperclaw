# Paperclaw — repo-wide conventions

Read this before working in any subtree.

## The contract-first rule (non-negotiable)

`contract/openapi.yaml` (OpenAPI 3.1) is the **single source of truth** for the API.

- Backend pydantic models in `backend/app/models/` **mirror** the contract.
- The frontend's `frontend/src/lib/api/types.ts` is **generated** from the contract with
  `openapi-typescript`. Never hand-edit it.
- Changing the contract is a **deliberate, announced event**. One side (backend or frontend)
  never changes it unilaterally. The flow is: propose the change → agree → edit
  `openapi.yaml` → regenerate frontend types → update backend models → both sides adapt.

If you find yourself wanting to add or rename a field, stop and change the contract first.

## How the two instances split

After this scaffold lands, work continues in **two separate Claude Code instances**:

- One scoped to `/backend` — implements FastAPI routers, pydantic models, agents, backtest,
  risk, execution, ledger, Postgres.
- One scoped to `/frontend` — implements Next.js pages, the typed API client, UI.

Both read `contract/openapi.yaml`. Neither edits the other's tree. Contract changes are
coordinated across both, never slipped in by one.

## Field names are the contract

Schema field names (e.g. `as_of_date`, `inputs_hash`, `target_weight`, `adjusted_size`) are
stable identifiers. Keep them byte-for-byte consistent across the spec, backend, and frontend.

## Forward-compatibility

v1 is backtest-only but the contract carries fields for later phases (e.g. `mode`, with
`"backtest"` the only valid value today). Don't strip these; later phases extend the enums
rather than reshape the schema.

## Secrets

All secrets live in `.env` (gitignored). `.env.example` lists every required variable with a
dummy value. Never commit real keys.

## Correctness invariants (deferred to later phases, but designed-for now)

These are NOT implemented in the scaffold phase. Stubs carry `TODO` markers so the next phase
honors them:

1. **As-of discipline** — agents must never receive data dated after `LedgerEntry.sim_date`.
   The data layer enforces a hard cutoff; a test must fail if it is violated.
2. **Idempotency** — writing a `LedgerEntry` for the same `(run_id, sim_date, symbol)` twice
   must not double-apply a fill. A unique constraint backs this.
3. **Selective + cached agent calls** — agents run only on strategy-proposed candidates (not
   every symbol every day), and responses are cached by `inputs_hash`.
