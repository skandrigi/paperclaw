# Frontend conventions

Next.js (App Router) + TypeScript + Tailwind for Paperclaw.

## Contract-first

`../contract/openapi.yaml` is the **single source of truth**. `src/lib/api/types.ts` is
**generated** from it with `openapi-typescript` — never hand-edit it. Regenerate with:

```bash
npm run gen:types
```

If you need a new or changed field, change the contract first (a deliberate, announced,
cross-side event — never unilateral). See the root `CLAUDE.md`.

## Layout

```
src/
  app/                 Next.js App Router pages
  lib/api/types.ts     GENERATED from the contract — do not hand-edit
  lib/api/client.ts    thin typed fetch wrapper over the generated types
```

## Conventions

- Plain, conventional Next.js + TypeScript. No clever abstractions. Small files, clear names.
- All API calls go through `src/lib/api/client.ts`, which is typed against the generated
  `types.ts`. No raw `fetch` to the backend scattered through components.
- The backend base URL comes from `NEXT_PUBLIC_API_BASE_URL`.
- Tailwind for styling.

## Phase status

Scaffold phase: generated types, a typed client, and one page that fetches `GET /strategies`
through the client and lists the strategies. No further UI yet.
