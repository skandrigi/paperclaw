/**
 * mockApi — a contract-typed, in-memory implementation of the API surface.
 * Conforms to `Api` (from ../client) so it is a drop-in for the real backend.
 *
 * Mirrors backend behavior closely enough to build and demo every view:
 *  - realistic latency,
 *  - a "running" run that transitions to "done" so polling is demoable,
 *  - createRun appends a queued run that then progresses.
 */
import type { Api } from "../client";
import type { components } from "../types";
import {
  RUN_DETAILS,
  RUN_SUMMARIES,
  STRATEGIES,
  buildLedger,
  buildResult,
} from "./data";

type S = components["schemas"];

const latency = (ms = 220) => new Promise((r) => setTimeout(r, ms));

// Mutable session state so created/running runs can progress in-memory.
const runs: S["RunDetail"][] = RUN_DETAILS.map((r) => ({ ...r }));

// Track when a run first started "running" so we can flip it to "done".
const startedAt = new Map<string, number>();
const RUN_DURATION_MS = 9000;

function progressStatus(run: S["RunDetail"]): S["RunStatus"] {
  if (run.status !== "running" && run.status !== "queued") return run.status;

  const first = startedAt.get(run.id);
  if (first === undefined) {
    startedAt.set(run.id, Date.now());
    return run.status === "queued" ? "queued" : "running";
  }
  const elapsed = Date.now() - first;
  if (run.status === "queued") {
    // queued -> running after a beat, then -> done.
    if (elapsed < 2500) return "queued";
    if (elapsed < RUN_DURATION_MS) return "running";
    return "done";
  }
  // running -> done
  return elapsed < RUN_DURATION_MS ? "running" : "done";
}

function sync(run: S["RunDetail"]): S["RunDetail"] {
  run.status = progressStatus(run);
  return run;
}

export const mockApi: Api = {
  async listStrategies() {
    await latency(160);
    return STRATEGIES;
  },

  async listRuns() {
    await latency();
    return runs.map((r) => {
      sync(r);
      return { run_id: r.id, name: r.name, status: r.status };
    });
  },

  async getRun(runId) {
    await latency(180);
    const run = runs.find((r) => r.id === runId);
    if (!run) throw notFound("Run not found");
    return sync(run);
  },

  async getRunResult(runId) {
    await latency(260);
    const run = runs.find((r) => r.id === runId);
    if (!run) throw notFound("Run not found");
    const status = sync(run).status;
    if (status === "queued" || status === "running") {
      return {
        run_id: runId,
        equity_curve: [],
        metrics: {
          total_return: 0,
          sharpe: 0,
          max_drawdown: 0,
          win_rate: 0,
          num_trades: 0,
        },
        status,
      };
    }
    return buildResult(runId, status);
  },

  async getRunLedger(runId, query) {
    await latency(240);
    const run = runs.find((r) => r.id === runId);
    if (!run) throw notFound("Run not found");
    if (sync(run).status !== "done") return [];
    let entries = buildLedger(runId);
    if (query?.date) entries = entries.filter((e) => e.sim_date === query.date);
    if (query?.symbol)
      entries = entries.filter(
        (e) => e.symbol.toUpperCase() === query.symbol!.toUpperCase(),
      );
    return entries;
  },

  async createRun(config) {
    await latency(320);
    const runId = crypto.randomUUID();
    runs.unshift({ id: runId, status: "queued", ...config });
    startedAt.set(runId, Date.now());
    return { run_id: runId, status: "queued" };
  },
};

function notFound(detail: string): Error {
  return new Error(`404 Not Found: ${detail}`);
}
