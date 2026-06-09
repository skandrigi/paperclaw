/**
 * The single entry point every component imports: `import { api } from "@/lib/api"`.
 *
 * One switch — NEXT_PUBLIC_USE_MOCKS — routes the typed client to the
 * contract-derived mock layer or the real backend. Both conform to `Api`,
 * so views are identical on either side. Flip the flag (Checkpoint 5) and
 * nothing else changes.
 *
 * Default is mocks ON, so a fresh checkout is fully demoable; set
 * NEXT_PUBLIC_USE_MOCKS=false to hit the real API at NEXT_PUBLIC_API_BASE_URL.
 */
import { realApi, type Api } from "./client";
import { mockApi } from "./mocks/handlers";

export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";

export const api: Api = USE_MOCKS ? mockApi : realApi;

// Re-export the contract-typed aliases so components have one import source.
export type {
  Api,
  StrategyInfo,
  RunConfigCreate,
  RunCreated,
  RunSummary,
  RunDetail,
  BacktestResult,
  LedgerEntry,
  StrategyGenerateRequest,
  GeneratedStrategy,
  StrategySpec,
  StrategyCondition,
} from "./client";
