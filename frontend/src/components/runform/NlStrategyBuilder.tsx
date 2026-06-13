"use client";

import { useState } from "react";
import { api, type GeneratedStrategy, type StrategySpec } from "@/lib/api";

const INDICATOR_LABEL: Record<string, string> = {
  sma: "SMA",
  ema: "EMA",
  rsi: "RSI",
  price: "Price",
  volume: "Volume",
};

const OPERATOR_LABEL: Record<string, string> = {
  gt: "is above",
  lt: "is below",
  cross_above: "crosses above",
  cross_below: "crosses below",
};

const EXAMPLES = [
  "Buy when the 14-day RSI drops below 30.",
  "Sell when the 14-day RSI rises above 70.",
  "Buy when the price crosses above 200.",
];

/** "RSI(14) is below 30" — a single condition in plain words. */
function describeCondition(c: StrategySpec["conditions"][number]): string {
  const indicator = INDICATOR_LABEL[c.indicator] ?? c.indicator;
  const head = c.period != null ? `${indicator}(${c.period})` : indicator;
  const op = OPERATOR_LABEL[c.operator] ?? c.operator;
  return `${head} ${op} ${c.threshold}`;
}

export function NlStrategyBuilder({
  description,
  onDescriptionChange,
  universe,
  spec,
  name,
  onGenerated,
  invalid,
}: {
  description: string;
  onDescriptionChange: (v: string) => void;
  universe: string[];
  spec: StrategySpec | null;
  name: string | null;
  onGenerated: (g: GeneratedStrategy | null) => void;
  invalid?: boolean;
}) {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    const desc = description.trim();
    if (!desc) {
      setError("Describe a strategy first.");
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const g = await api.generateStrategy({
        description: desc,
        universe: universe.length ? universe : null,
      });
      onGenerated(g);
    } catch (e) {
      onGenerated(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  }

  const canGenerate = description.trim().length > 0 && !generating;

  return (
    <div className="sm:col-span-2 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="nl-desc"
          className="text-2xs font-bold uppercase tracking-[0.1em] text-fg"
        >
          Describe your strategy
        </label>
        <textarea
          id="nl-desc"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          rows={3}
          placeholder="e.g. Buy when the 14-day RSI drops below 30."
          aria-invalid={invalid || undefined}
          className={`w-full resize-y border bg-raised px-3 py-2 font-serif text-md leading-relaxed text-fg placeholder:text-faint transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
            invalid ? "border-sell" : "border-line-strong"
          }`}
        />
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onDescriptionChange(ex)}
              className="border border-line bg-raised px-2 py-1 font-serif text-xs italic text-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={generate}
          disabled={!canGenerate}
          aria-busy={generating}
          className="inline-flex items-center gap-2 border border-fg bg-raised px-3 py-1.5 text-sm font-bold uppercase tracking-[0.04em] text-fg transition-colors hover:bg-fg hover:text-bg disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          {generating ? (
            <>
              <span className="h-1.5 w-1.5 animate-pulse bg-signal" />
              Generating…
            </>
          ) : spec ? (
            "Regenerate"
          ) : (
            "Generate strategy"
          )}
        </button>
        <span className="text-xs text-faint">
          Translated to a declarative spec by a local model.
        </span>
      </div>

      {error && (
        <p className="border-2 border-sell bg-sell/5 px-3 py-2 text-sm font-medium text-sell">
          Couldn’t generate: {error}
        </p>
      )}

      {spec && <SpecCard spec={spec} name={name} />}
    </div>
  );
}

/**
 * The generated spec, typeset like the clause it is: serif preamble,
 * numbered mono conditions, the side in its semantic color.
 */
function SpecCard({ spec, name }: { spec: StrategySpec; name: string | null }) {
  const sideClass = spec.side === "buy" ? "text-buy" : "text-sell";
  const joiner = spec.combine === "all" ? "all" : "any";
  return (
    <div className="border border-fg bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-fg px-3 py-2">
        <span className="font-serif text-md font-semibold text-fg">
          {name ?? "Generated strategy"}
        </span>
        <span className="bg-signal/20 px-1.5 py-0.5 text-2xs font-bold uppercase tracking-[0.1em] text-accent">
          generated
        </span>
      </header>
      <div className="flex flex-col gap-3 px-3 py-3">
        <p className="font-serif text-md text-muted">
          When <span className="font-semibold text-fg">{joiner}</span> of these hold,{" "}
          <span className={`font-semibold uppercase ${sideClass}`}>{spec.side}</span>{" "}
          with{" "}
          <span className="font-mono text-sm text-fg tnum">
            {Math.round(spec.target_weight * 100)}%
          </span>{" "}
          of equity:
        </p>
        <ul className="flex flex-col gap-1.5">
          {spec.conditions.map((c, i) => (
            <li key={i} className="flex items-baseline gap-2.5 text-sm text-fg">
              <span className="font-serif text-xs font-bold text-faint tnum">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="font-mono tnum">{describeCondition(c)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
