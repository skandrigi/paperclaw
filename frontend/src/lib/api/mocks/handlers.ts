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

  async generateStrategy(body) {
    await latency(700); // stand in for local-model latency
    return mockGenerate(body.description);
  },

  async createRun(config) {
    await latency(320);
    const runId = crypto.randomUUID();
    runs.unshift({ id: runId, status: "queued", ...config });
    startedAt.set(runId, Date.now());
    return { run_id: runId, status: "queued" };
  },
};

/**
 * A tiny deterministic stand-in for the backend's local-model generator: light keyword parsing
 * into a single, schema-valid condition. Good enough to demo the flow on mocks; the real backend
 * uses Ollama. Defaults to an RSI-oversold buy when nothing recognizable is found.
 */
function mockGenerate(description: string): S["GeneratedStrategy"] {
  const text = description.toLowerCase();
  const num = (re: RegExp, fallback: number) => {
    const m = text.match(re);
    return m ? Number(m[1]) : fallback;
  };

  const side: S["Side"] = /\bsell|exit|short\b/.test(text) ? "sell" : "buy";

  let indicator: S["Indicator"] = "rsi";
  let period: number | null = num(/(\d+)[ -]?day|\bperiod\s*(\d+)/, 14);
  if (/\bsma|simple moving average\b/.test(text)) indicator = "sma";
  else if (/\bema|exponential moving average|moving average\b/.test(text))
    indicator = "ema";
  else if (/\bvolume\b/.test(text)) {
    indicator = "volume";
    period = null;
  } else if (/\bprice\b/.test(text) && !/\brsi\b/.test(text)) {
    indicator = "price";
    period = null;
  }

  let operator: S["ConditionOperator"] = "lt";
  if (/cross(es)? above|crosses up/.test(text)) operator = "cross_above";
  else if (/cross(es)? below|crosses down/.test(text)) operator = "cross_below";
  else if (/above|over|greater|exceeds|rises?/.test(text)) operator = "gt";
  else if (/below|under|less|drops?|falls?/.test(text)) operator = "lt";

  const threshold = num(/(\d+(?:\.\d+)?)(?!\s*[- ]?day)/, indicator === "rsi" ? 30 : 0);
  const pct = num(/(\d+(?:\.\d+)?)\s*%/, 20);

  const spec: S["StrategySpec"] = {
    conditions: [{ indicator, period, operator, threshold }],
    combine: "all",
    side,
    target_weight: Math.min(Math.max(pct / 100, 0), 1),
  };
  const cleaned = description.trim().slice(0, 60) || "Generated strategy";
  return {
    name: cleaned[0].toUpperCase() + cleaned.slice(1),
    type: "nl_generated",
    spec,
  };
}

function notFound(detail: string): Error {
  return new Error(`404 Not Found: ${detail}`);
}
