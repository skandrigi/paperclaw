import type { components } from "@/lib/api/types";
import { num, pct, signedPct } from "@/lib/format";

type Metrics = components["schemas"]["BacktestMetrics"];

type Cell = { label: string; value: string; tone?: "buy" | "sell" | "fg" };

/**
 * The scoreboard: one ruled figures row under a heavy editorial rule, set
 * large because the verdict of a backtest IS the headline. Hairlines come
 * from a 1px gap over a line-colored bg so they stay clean when wrapping.
 * Only direction-bearing metrics take semantic color.
 */
export function MetricStrip({ metrics }: { metrics: Metrics }) {
  const cells: Cell[] = [
    {
      label: "Total return",
      value: signedPct(metrics.total_return),
      tone: metrics.total_return >= 0 ? "buy" : "sell",
    },
    { label: "Sharpe", value: num(metrics.sharpe, 2), tone: "fg" },
    {
      label: "Max drawdown",
      value: `-${pct(metrics.max_drawdown)}`,
      tone: "sell",
    },
    { label: "Win rate", value: pct(metrics.win_rate, 0), tone: "fg" },
    { label: "Trades", value: String(metrics.num_trades), tone: "fg" },
  ];

  return (
    <dl className="flex flex-wrap gap-px border-y-[3px] border-fg bg-line shadow-paper">
      {cells.map((c) => (
        <div
          key={c.label}
          className="flex min-w-[150px] flex-1 flex-col gap-1.5 bg-bg px-4 py-4"
        >
          <dt className="text-2xs font-bold uppercase tracking-[0.1em] text-faint">
            {c.label}
          </dt>
          <dd
            className={[
              "font-mono text-xl font-medium tnum",
              c.tone === "buy"
                ? "text-buy"
                : c.tone === "sell"
                  ? "text-sell"
                  : "text-fg",
            ].join(" ")}
          >
            {c.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
