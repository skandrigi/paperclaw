/**
 * Contract-derived mock fixtures.
 *
 * Every value here is typed against the GENERATED schema types (`../types`),
 * so mocks cannot drift from `contract/openapi.yaml`. Data is deterministic
 * (seeded) so the UI is stable across reloads.
 */
import type { components } from "../types";

type S = components["schemas"];
type StrategyInfo = S["StrategyInfo"];
type RunConfig = S["RunConfig"];
type RunDetail = S["RunDetail"];
type RunSummary = S["RunSummary"];
type BacktestResult = S["BacktestResult"];
type LedgerEntry = S["LedgerEntry"];
type AgentOpinion = S["AgentOpinion"];
type TradeProposal = S["TradeProposal"];
type Stance = S["Stance"];
type RunStatus = S["RunStatus"];

// ----- deterministic helpers -----

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function isWeekend(iso: string): boolean {
  const day = new Date(iso + "T00:00:00Z").getUTCDay();
  return day === 0 || day === 6;
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

// ----- strategies (GET /strategies) -----

export const STRATEGIES: StrategyInfo[] = [
  {
    type: "ma_crossover",
    name: "Moving Average Crossover",
    description:
      "Goes long when the fast moving average crosses above the slow one, flat when it crosses back below.",
    param_schema: {
      type: "object",
      properties: {
        fast: { type: "integer", default: 20, minimum: 2, maximum: 100 },
        slow: { type: "integer", default: 50, minimum: 5, maximum: 300 },
      },
      required: ["fast", "slow"],
    },
  },
  {
    type: "rsi_reversion",
    name: "RSI Mean Reversion",
    description:
      "Buys oversold names (RSI below the lower band) and trims when RSI returns above the upper band.",
    param_schema: {
      type: "object",
      properties: {
        period: { type: "integer", default: 14, minimum: 2, maximum: 50 },
        lower: { type: "integer", default: 30, minimum: 5, maximum: 45 },
        upper: { type: "integer", default: 70, minimum: 55, maximum: 95 },
      },
      required: ["period", "lower", "upper"],
    },
  },
  {
    type: "buy_hold",
    name: "Buy & Hold",
    description:
      "Equal-weights the universe on day one and holds. A passive baseline for the advised strategies.",
    param_schema: { type: "object", properties: {} },
  },
];

// ----- run configurations -----

const TECH = ["AAPL", "MSFT", "AMZN", "GOOGL", "META", "NVDA"];
const WIDE = [...TECH, "JPM", "JNJ", "V", "XOM"];

type RunSeed = {
  id: string;
  name: string;
  status: RunStatus;
  config: Omit<RunConfig, "id">;
  seed: number;
};

const RUN_SEEDS: RunSeed[] = [
  {
    id: "3f7c1b2a-2e4d-4a9c-9b1e-1a2b3c4d5e6f",
    name: "MA crossover demo",
    status: "done",
    seed: 11,
    config: {
      name: "MA crossover demo",
      mode: "backtest",
      universe: WIDE,
      start_date: "2022-01-03",
      end_date: "2023-12-29",
      starting_capital: 100000,
      strategy: { type: "ma_crossover", params: { fast: 20, slow: 50 } },
      advisors_enabled: ["chart", "news", "macro"],
      aggregator: {
        type: "weighted_vote",
        weights: { chart: 0.5, news: 0.3, macro: 0.2 },
      },
      risk: { max_position_pct: 0.2, max_drawdown_pct: 0.25, long_only: true },
      cadence: "daily",
    },
  },
  {
    id: "7a1d9c44-5b62-4f0e-8a3d-2c6e7f81b903",
    name: "RSI reversion · tech",
    status: "done",
    seed: 29,
    config: {
      name: "RSI reversion · tech",
      mode: "backtest",
      universe: TECH,
      start_date: "2022-06-01",
      end_date: "2023-12-29",
      starting_capital: 50000,
      strategy: {
        type: "rsi_reversion",
        params: { period: 14, lower: 30, upper: 70 },
      },
      advisors_enabled: ["chart", "news", "macro"],
      aggregator: { type: "pm_agent" },
      risk: { max_position_pct: 0.15, max_drawdown_pct: 0.2, long_only: true },
      cadence: "daily",
    },
  },
  {
    id: "b2e8f6a1-9d33-47c5-bb71-0e4a5d6c7f12",
    name: "Buy & hold baseline",
    status: "running",
    seed: 7,
    config: {
      name: "Buy & hold baseline",
      mode: "backtest",
      universe: WIDE,
      start_date: "2022-01-03",
      end_date: "2023-12-29",
      starting_capital: 100000,
      strategy: { type: "buy_hold", params: {} },
      advisors_enabled: ["chart", "macro"],
      aggregator: { type: "weighted_vote", weights: { chart: 0.6, macro: 0.4 } },
      risk: { max_position_pct: 0.3, max_drawdown_pct: 0.35, long_only: true },
      cadence: "daily",
    },
  },
  {
    id: "c41a0b77-3e2f-4d18-9a6c-5b8e9f10d234",
    name: "MA crossover · wide universe",
    status: "queued",
    seed: 41,
    config: {
      name: "MA crossover · wide universe",
      mode: "backtest",
      universe: WIDE,
      start_date: "2021-01-04",
      end_date: "2023-12-29",
      starting_capital: 250000,
      strategy: { type: "ma_crossover", params: { fast: 10, slow: 100 } },
      advisors_enabled: ["chart", "news", "macro"],
      aggregator: {
        type: "weighted_vote",
        weights: { chart: 0.4, news: 0.4, macro: 0.2 },
      },
      risk: { max_position_pct: 0.1, max_drawdown_pct: 0.3, long_only: true },
      cadence: "daily",
    },
  },
  {
    id: "d9f2e3b0-6c81-4a47-83d5-7e1c2a3b4c56",
    name: "RSI reversion · aggressive",
    status: "error",
    seed: 99,
    config: {
      name: "RSI reversion · aggressive",
      mode: "backtest",
      universe: TECH,
      start_date: "2023-01-03",
      end_date: "2023-12-29",
      starting_capital: 75000,
      strategy: {
        type: "rsi_reversion",
        params: { period: 5, lower: 20, upper: 80 },
      },
      advisors_enabled: ["chart", "news", "macro"],
      aggregator: { type: "pm_agent" },
      risk: { max_position_pct: 0.4, max_drawdown_pct: 0.5, long_only: false },
      cadence: "daily",
    },
  },
];

export const RUN_DETAILS: RunDetail[] = RUN_SEEDS.map((r) => ({
  id: r.id,
  status: r.status,
  ...r.config,
}));

export const RUN_SUMMARIES: RunSummary[] = RUN_SEEDS.map((r) => ({
  run_id: r.id,
  name: r.name,
  status: r.status,
}));

// ----- equity curves + metrics (GET /runs/{id}/result) -----

function buildEquityCurve(
  start: string,
  end: string,
  startingCapital: number,
  drift: number,
  vol: number,
  seed: number,
): S["EquityPoint"][] {
  const rand = mulberry32(seed);
  const points: S["EquityPoint"][] = [];
  let equity = startingCapital;
  let cursor = start;
  const endTime = new Date(end + "T00:00:00Z").getTime();
  while (new Date(cursor + "T00:00:00Z").getTime() <= endTime) {
    if (!isWeekend(cursor)) {
      // geometric random walk with mild drift + occasional symmetric shocks
      const shock = rand() < 0.025 ? (rand() - 0.5) * vol * 5 : 0;
      const ret = drift + (rand() - 0.5) * vol + shock;
      equity = Math.max(equity * (1 + ret), startingCapital * 0.4);
      points.push({ date: cursor, equity: round(equity, 2) });
    }
    cursor = addDays(cursor, 1);
  }
  return points;
}

function metricsFromCurve(
  curve: S["EquityPoint"][],
  numTrades: number,
  winRate: number,
): S["BacktestMetrics"] {
  const first = curve[0].equity;
  const last = curve[curve.length - 1].equity;
  let peak = first;
  let maxDd = 0;
  const rets: number[] = [];
  for (let i = 0; i < curve.length; i++) {
    peak = Math.max(peak, curve[i].equity);
    maxDd = Math.max(maxDd, (peak - curve[i].equity) / peak);
    if (i > 0) rets.push(curve[i].equity / curve[i - 1].equity - 1);
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd =
    Math.sqrt(
      rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length,
    ) || 1e-9;
  const sharpe = (mean / sd) * Math.sqrt(252);
  return {
    total_return: round(last / first - 1, 4),
    sharpe: round(sharpe, 2),
    max_drawdown: round(maxDd, 4),
    win_rate: round(winRate, 2),
    num_trades: numTrades,
  };
}

const RESULT_PARAMS: Record<
  string,
  { drift: number; vol: number; numTrades: number; winRate: number }
> = {
  "3f7c1b2a-2e4d-4a9c-9b1e-1a2b3c4d5e6f": {
    drift: 0.00095,
    vol: 0.011,
    numTrades: 73,
    winRate: 0.56,
  },
  "7a1d9c44-5b62-4f0e-8a3d-2c6e7f81b903": {
    drift: 0.0005,
    vol: 0.016,
    numTrades: 112,
    winRate: 0.49,
  },
  "b2e8f6a1-9d33-47c5-bb71-0e4a5d6c7f12": {
    drift: 0.0007,
    vol: 0.01,
    numTrades: 10,
    winRate: 0.6,
  },
};

export function buildResult(runId: string, status: RunStatus): BacktestResult {
  const seed = RUN_SEEDS.find((r) => r.id === runId);
  const p = RESULT_PARAMS[runId];
  if (!seed || !p) {
    return { run_id: runId, equity_curve: [], metrics: emptyMetrics(), status };
  }
  const curve = buildEquityCurve(
    seed.config.start_date,
    seed.config.end_date,
    seed.config.starting_capital,
    p.drift,
    p.vol,
    seed.seed,
  );
  return {
    run_id: runId,
    equity_curve: curve,
    metrics: metricsFromCurve(curve, p.numTrades, p.winRate),
    status,
  };
}

function emptyMetrics(): S["BacktestMetrics"] {
  return {
    total_return: 0,
    sharpe: 0,
    max_drawdown: 0,
    win_rate: 0,
    num_trades: 0,
  };
}

// ----- ledger (GET /runs/{id}/ledger) -----

const PRICES: Record<string, number> = {
  AAPL: 187.42,
  MSFT: 372.1,
  AMZN: 146.8,
  GOOGL: 138.45,
  META: 352.6,
  NVDA: 487.3,
  JPM: 168.9,
  JNJ: 156.2,
  V: 259.7,
  XOM: 101.4,
};

type Archetype =
  | "agree_buy"
  | "disagree_hold"
  | "risk_veto"
  | "size_capped"
  | "agree_sell"
  | "news_override";

function chartRationale(stance: Stance): string {
  if (stance === "buy")
    return "20-day MA crossed above the 50-day on a 1.4x volume expansion; higher-low structure intact.";
  if (stance === "sell")
    return "Lost the 50-day on heavy distribution; momentum (RSI) rolling over from overbought.";
  return "Coiling inside the 20/50-day band with no volume signal; wait for a break.";
}
function newsRationale(stance: Stance): string {
  if (stance === "buy")
    return "Earnings beat with raised guidance; sell-side revisions trending higher into the print.";
  if (stance === "sell")
    return "Soft guidance and a downgrade on margin concerns; headline sentiment turned negative.";
  return "Quiet news week; nothing in the tape to move the position either way.";
}
function macroRationale(stance: Stance): string {
  if (stance === "buy")
    return "Cooling CPI and a dovish Fed tilt are supportive for long-duration growth names.";
  if (stance === "sell")
    return "Rising real yields pressure the multiple; defensive rotation out of the sector.";
  return "Macro cross-currents offset; rates path unclear ahead of the next print.";
}

function opinion(
  agent: AgentOpinion["agent"],
  symbol: string,
  date: string,
  stance: Stance,
  confidence: number,
): AgentOpinion {
  const rationale =
    agent === "chart"
      ? chartRationale(stance)
      : agent === "news"
        ? newsRationale(stance)
        : macroRationale(stance);
  return {
    agent,
    symbol,
    as_of_date: date,
    stance,
    confidence: round(confidence, 2),
    rationale,
    inputs_hash: `sha256:${(symbol + date + agent).length.toString(16)}${Math.abs(
      hashStr(symbol + date + agent),
    )
      .toString(16)
      .slice(0, 10)}`,
  };
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

function buildEntry(
  runId: string,
  enabledAdvisors: AgentOpinion["agent"][],
  date: string,
  symbol: string,
  archetype: Archetype,
  rand: () => number,
  portfolioCash: number,
  portfolioEquity: number,
): LedgerEntry {
  const price = PRICES[symbol] ?? 100;

  // strategy signal
  const buySide = archetype !== "agree_sell";
  const signal: TradeProposal | null = {
    symbol,
    side: buySide ? "buy" : "sell",
    target_weight: round(0.08 + rand() * 0.07, 3),
    source: "strategy",
    reason: buySide
      ? "Fast MA crossed above slow MA."
      : "Fast MA crossed back below slow MA.",
  };

  // advisor stances per archetype
  const stanceMap: Record<Archetype, Record<string, [Stance, number]>> = {
    agree_buy: {
      chart: ["buy", 0.78],
      news: ["buy", 0.66],
      macro: ["hold", 0.55],
    },
    disagree_hold: {
      chart: ["buy", 0.61],
      news: ["sell", 0.64],
      macro: ["hold", 0.58],
    },
    risk_veto: {
      chart: ["buy", 0.83],
      news: ["buy", 0.71],
      macro: ["buy", 0.62],
    },
    size_capped: {
      chart: ["buy", 0.74],
      news: ["hold", 0.5],
      macro: ["buy", 0.6],
    },
    agree_sell: {
      chart: ["sell", 0.7],
      news: ["sell", 0.68],
      macro: ["hold", 0.52],
    },
    news_override: {
      chart: ["buy", 0.69],
      news: ["sell", 0.81],
      macro: ["sell", 0.6],
    },
  };

  const opinions: AgentOpinion[] = enabledAdvisors.map((a) => {
    const [stance, conf] = stanceMap[archetype][a] ?? ["hold", 0.5];
    return opinion(a, symbol, date, stance, conf);
  });

  // aggregate
  const buyW = opinions
    .filter((o) => o.stance === "buy")
    .reduce((a, o) => a + o.confidence, 0);
  const sellW = opinions
    .filter((o) => o.stance === "sell")
    .reduce((a, o) => a + o.confidence, 0);
  let decisionSide: S["DecisionSide"];
  let aggConf: number;
  if (Math.abs(buyW - sellW) < 0.25) {
    decisionSide = "hold";
    aggConf = 0.45 + rand() * 0.1;
  } else if (buyW > sellW) {
    decisionSide = "buy";
    aggConf = Math.min(0.9, 0.5 + buyW / (enabledAdvisors.length * 1.6));
  } else {
    decisionSide = "sell";
    aggConf = Math.min(0.9, 0.5 + sellW / (enabledAdvisors.length * 1.6));
  }

  const requestedNotional = portfolioEquity * (signal?.target_weight ?? 0.1);
  const requestedSize =
    decisionSide === "hold" ? 0 : Math.floor(requestedNotional / price);

  const aggRationale =
    decisionSide === "hold"
      ? "Advisors split: chart constructive but news flags risk; standing aside."
      : decisionSide === "buy"
        ? "Strategy buy confirmed by the panel; sizing to target weight."
        : "Panel leans sell on deteriorating fundamentals; reducing exposure.";

  const aggregated: S["AggregatedDecision"] = {
    symbol,
    side: decisionSide,
    size: requestedSize,
    confidence: round(aggConf, 2),
    rationale: aggRationale,
    strategy_signal: signal,
    contributing_opinions: opinions,
  };

  // risk gate
  let approved: boolean;
  let vetoed = false;
  let adjustedSize = requestedSize;
  let riskReason: string;
  const maxNotional = portfolioEquity * 0.2;
  if (decisionSide === "hold") {
    approved = false;
    riskReason = "No actionable decision; nothing to gate.";
  } else if (archetype === "risk_veto") {
    approved = false;
    vetoed = true;
    adjustedSize = 0;
    riskReason =
      "Vetoed: portfolio drawdown within 2% of the 25% limit; no new risk added.";
  } else if (requestedSize * price > maxNotional) {
    approved = true;
    adjustedSize = Math.floor(maxNotional / price);
    riskReason = `Capped to max_position_pct (20%): ${requestedSize} → ${adjustedSize} sh.`;
  } else {
    approved = true;
    riskReason = "Within position and drawdown limits.";
  }

  // fill
  const fills = approved && adjustedSize > 0;
  const fillPrice = round(price * (1 + (rand() - 0.45) * 0.004), 2);
  const fill: S["Fill"] | null = fills
    ? {
        symbol,
        side: decisionSide === "sell" ? "sell" : "buy",
        qty: adjustedSize,
        price: fillPrice,
        slippage: round(rand() * 0.08, 2),
        commission: 0,
        timestamp: `${date}T20:00:00Z`,
      }
    : null;

  // portfolio snapshot (illustrative)
  const positions: Record<string, S["Position"]> = {
    [symbol]: { qty: fills ? adjustedSize : 0, avg_price: fillPrice },
  };
  const portfolio: S["PortfolioSnapshot"] = {
    cash: round(portfolioCash, 2),
    equity: round(portfolioEquity, 2),
    positions,
  };

  return {
    run_id: runId,
    sim_date: date,
    symbol,
    strategy_signal: signal,
    opinions,
    aggregated,
    risk: { approved, vetoed, adjusted_size: adjustedSize, reason: riskReason },
    fill,
    portfolio,
  };
}

const ARCHETYPE_CYCLE: Archetype[] = [
  "agree_buy",
  "disagree_hold",
  "risk_veto",
  "size_capped",
  "agree_sell",
  "news_override",
];

const LEDGER_CACHE = new Map<string, LedgerEntry[]>();

export function buildLedger(runId: string): LedgerEntry[] {
  const cached = LEDGER_CACHE.get(runId);
  if (cached) return cached;

  const seed = RUN_SEEDS.find((r) => r.id === runId);
  if (!seed) return [];
  const rand = mulberry32(seed.seed * 7 + 3);
  const advisors = seed.config.advisors_enabled;
  const universe = seed.config.universe;
  const entries: LedgerEntry[] = [];

  // ~6 decision dates spread across the run, a few symbols each.
  const totalDays = Math.round(
    (new Date(seed.config.end_date + "T00:00:00Z").getTime() -
      new Date(seed.config.start_date + "T00:00:00Z").getTime()) /
      86400000,
  );
  const dateCount = 7;
  let cash = seed.config.starting_capital * 0.4;
  let equity = seed.config.starting_capital;
  let k = 0;
  for (let d = 0; d < dateCount; d++) {
    let date = addDays(
      seed.config.start_date,
      Math.floor(((d + 0.5) / dateCount) * totalDays),
    );
    while (isWeekend(date)) date = addDays(date, 1);
    const symbolsToday = 2 + Math.floor(rand() * 2); // 2–3 symbols
    for (let s = 0; s < symbolsToday; s++) {
      const symbol = universe[(d * 3 + s) % universe.length];
      const archetype = ARCHETYPE_CYCLE[k % ARCHETYPE_CYCLE.length];
      k++;
      equity = round(equity * (1 + (rand() - 0.45) * 0.02), 2);
      entries.push(
        buildEntry(runId, advisors, date, symbol, archetype, rand, cash, equity),
      );
    }
  }
  LEDGER_CACHE.set(runId, entries);
  return entries;
}
