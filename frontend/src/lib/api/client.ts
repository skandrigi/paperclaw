/**
 * Thin typed fetch wrapper over the Paperclaw API.
 *
 * CONTRACT-FIRST: all types come from `./types`, generated from
 * /contract/openapi.yaml. Never hand-edit types.ts; regenerate with `npm run gen:types`.
 */

import type { components } from "./types";

type Schemas = components["schemas"];

// Convenience aliases for the schemas this app uses.
export type StrategyInfo = Schemas["StrategyInfo"];
export type RunConfigCreate = Schemas["RunConfigCreate"];
export type RunCreated = Schemas["RunCreated"];
export type RunSummary = Schemas["RunSummary"];
export type RunDetail = Schemas["RunDetail"];
export type BacktestResult = Schemas["BacktestResult"];
export type LedgerEntry = Schemas["LedgerEntry"];

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function get<T>(
  path: string,
  query?: Record<string, string | undefined>,
): Promise<T> {
  const url = new URL(path, BASE_URL);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) url.searchParams.set(k, v);
    }
  }
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

async function post<TBody, TResp>(path: string, body: TBody): Promise<TResp> {
  const res = await fetch(new URL(path, BASE_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`POST ${path} failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as TResp;
}

/**
 * The real backend implementation. Selected by `./index` when
 * NEXT_PUBLIC_USE_MOCKS is off. Components never import this directly — they
 * import the switched `api` from `@/lib/api`.
 */
export const realApi = {
  listStrategies: () => get<StrategyInfo[]>("/strategies"),
  createRun: (config: RunConfigCreate) =>
    post<RunConfigCreate, RunCreated>("/runs", config),
  listRuns: () => get<RunSummary[]>("/runs"),
  getRun: (runId: string) => get<RunDetail>(`/runs/${runId}`),
  getRunResult: (runId: string) =>
    get<BacktestResult>(`/runs/${runId}/result`),
  getRunLedger: (runId: string, query?: { date?: string; symbol?: string }) =>
    get<LedgerEntry[]>(`/runs/${runId}/ledger`, query),
};

/** The API surface every component depends on; mocks must conform to it. */
export type Api = typeof realApi;
