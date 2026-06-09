/**
 * Run-config form model, validation, and builder.
 *
 * The form holds loose UI state; `validate()` is the single gate that either
 * reports field errors or returns a fully typed `RunConfigCreate`. Because the
 * return type is the generated contract type, an invalid config literally
 * cannot be constructed here — the form's submit button is bound to this.
 */
import type { RunConfigCreate, StrategyInfo, StrategySpec } from "@/lib/api";
import type { components } from "@/lib/api/types";

type Schemas = components["schemas"];
export type StrategyType = Schemas["StrategyConfig"]["type"];
export type AggregatorType = Schemas["AggregatorConfig"]["type"];

// The synthetic "Natural language" option — not returned by GET /strategies (it's reached via
// POST /strategies/generate), but offered in the picker alongside the predefined strategies.
export const NL_STRATEGY_TYPE = "nl_generated" as const;

export const ADVISORS = ["chart", "news", "macro"] as const;
export type AdvisorId = (typeof ADVISORS)[number];

export const ADVISOR_LABELS: Record<AdvisorId, string> = {
  chart: "Chart",
  news: "News",
  macro: "Macro",
};

export const AGGREGATORS: { value: AggregatorType; label: string; blurb: string }[] = [
  {
    value: "weighted_vote",
    label: "Weighted vote",
    blurb: "Combine advisor stances by fixed per-advisor weights.",
  },
  {
    value: "pm_agent",
    label: "PM agent",
    blurb: "A portfolio-manager agent reconciles the advisors itself.",
  },
];

export type RunForm = {
  name: string;
  universe: string[];
  start_date: string;
  end_date: string;
  starting_capital: string;
  strategyType: StrategyType;
  params: Record<string, number>;
  // Natural-language strategy: the user's description and the spec generated from it (null until
  // they generate one). Only relevant when strategyType === "nl_generated".
  nlDescription: string;
  nlSpec: StrategySpec | null;
  nlName: string | null;
  advisors: Record<AdvisorId, boolean>;
  aggregatorType: AggregatorType;
  weights: Record<AdvisorId, number>;
  risk: { max_position_pct: number; max_drawdown_pct: number; long_only: boolean };
};

export type Errors = Record<string, string>;

export function defaultForm(): RunForm {
  return {
    name: "",
    universe: ["AAPL", "MSFT", "AMZN", "GOOGL", "META", "NVDA"],
    start_date: "2022-01-03",
    end_date: "2023-12-29",
    starting_capital: "100000",
    strategyType: "ma_crossover",
    params: {},
    nlDescription: "",
    nlSpec: null,
    nlName: null,
    advisors: { chart: true, news: true, macro: true },
    aggregatorType: "weighted_vote",
    weights: { chart: 0.5, news: 0.3, macro: 0.2 },
    risk: { max_position_pct: 0.2, max_drawdown_pct: 0.25, long_only: true },
  };
}

export type ParamField = {
  key: string;
  type: "integer" | "number";
  def: number;
  min?: number;
  max?: number;
};

/** Read a strategy's parameter fields out of its JSON-Schema-shaped param_schema. */
export function paramFields(info: StrategyInfo | undefined): ParamField[] {
  if (!info) return [];
  const schema = info.param_schema as {
    properties?: Record<string, Record<string, unknown>>;
  };
  const props = schema.properties ?? {};
  return Object.entries(props).map(([key, p]) => ({
    key,
    type: p.type === "number" ? "number" : "integer",
    def: typeof p.default === "number" ? p.default : 0,
    min: typeof p.minimum === "number" ? p.minimum : undefined,
    max: typeof p.maximum === "number" ? p.maximum : undefined,
  }));
}

/** Initial param values for a strategy, from its schema defaults. */
export function defaultParams(info: StrategyInfo | undefined): Record<string, number> {
  return Object.fromEntries(paramFields(info).map((f) => [f.key, f.def]));
}

const SYMBOL_RE = /^[A-Z][A-Z.]{0,9}$/;

export function normalizeSymbol(raw: string): string | null {
  const s = raw.trim().toUpperCase();
  return SYMBOL_RE.test(s) ? s : null;
}

export function validate(
  form: RunForm,
  strategies: StrategyInfo[],
): { errors: Errors; value: RunConfigCreate | null } {
  const errors: Errors = {};

  const name = form.name.trim();
  if (!name) errors.name = "Give the run a name.";

  if (form.universe.length === 0) errors.universe = "Add at least one symbol.";

  if (!form.start_date) errors.start_date = "Pick a start date.";
  if (!form.end_date) errors.end_date = "Pick an end date.";
  if (form.start_date && form.end_date && form.start_date >= form.end_date)
    errors.end_date = "End date must be after the start date.";

  const capital = Number(form.starting_capital);
  if (!form.starting_capital.trim() || !Number.isFinite(capital) || capital <= 0)
    errors.starting_capital = "Enter a positive starting capital.";

  const isNl = form.strategyType === NL_STRATEGY_TYPE;
  if (isNl) {
    // No param fields for nl_generated; it must have a generated spec to run.
    if (!form.nlSpec) errors.strategy = "Generate a strategy from your description first.";
  } else {
    const info = strategies.find((s) => s.type === form.strategyType);
    for (const f of paramFields(info)) {
      const v = form.params[f.key];
      if (v === undefined || !Number.isFinite(v)) {
        errors[`param_${f.key}`] = "Required.";
        continue;
      }
      if (f.type === "integer" && !Number.isInteger(v))
        errors[`param_${f.key}`] = "Whole number.";
      if (f.min !== undefined && v < f.min) errors[`param_${f.key}`] = `Min ${f.min}.`;
      if (f.max !== undefined && v > f.max) errors[`param_${f.key}`] = `Max ${f.max}.`;
    }
    // Strategy-specific cross-field rules.
    if (form.strategyType === "ma_crossover") {
      if (
        Number.isFinite(form.params.fast) &&
        Number.isFinite(form.params.slow) &&
        form.params.fast >= form.params.slow
      )
        errors.param_slow = "Slow must exceed fast.";
    }
    if (form.strategyType === "rsi_reversion") {
      if (
        Number.isFinite(form.params.lower) &&
        Number.isFinite(form.params.upper) &&
        form.params.lower >= form.params.upper
      )
        errors.param_upper = "Upper must exceed lower.";
    }
  }

  const enabled = ADVISORS.filter((a) => form.advisors[a]);
  if (enabled.length === 0) errors.advisors = "Enable at least one advisor.";

  if (form.aggregatorType === "weighted_vote" && enabled.length > 0) {
    let sum = 0;
    for (const a of enabled) {
      const w = form.weights[a];
      if (w === undefined || !Number.isFinite(w) || w < 0) {
        errors.weights = "Weights must be zero or positive.";
      } else {
        sum += w;
      }
    }
    if (!errors.weights && sum <= 0)
      errors.weights = "Weights must sum to more than zero.";
  }

  const { max_position_pct, max_drawdown_pct } = form.risk;
  if (!(max_position_pct > 0 && max_position_pct <= 1))
    errors.risk_max_position_pct = "Between 0 and 1.";
  if (!(max_drawdown_pct > 0 && max_drawdown_pct <= 1))
    errors.risk_max_drawdown_pct = "Between 0 and 1.";

  if (Object.keys(errors).length > 0) return { errors, value: null };

  const value: RunConfigCreate = {
    name,
    mode: "backtest",
    universe: form.universe,
    start_date: form.start_date,
    end_date: form.end_date,
    starting_capital: capital,
    strategy:
      isNl && form.nlSpec
        ? {
            type: NL_STRATEGY_TYPE,
            params: form.nlSpec as unknown as Record<string, unknown>,
          }
        : { type: form.strategyType, params: { ...form.params } },
    advisors_enabled: enabled,
    aggregator:
      form.aggregatorType === "weighted_vote"
        ? {
            type: "weighted_vote",
            weights: Object.fromEntries(enabled.map((a) => [a, form.weights[a]])),
          }
        : { type: "pm_agent" },
    risk: { ...form.risk },
    cadence: "daily",
  };
  return { errors, value };
}
