import type { components } from "@/lib/api/types";
import { num, pct, signedPct } from "@/lib/format";

type Metrics = components["schemas"]["BacktestMetrics"];

type Cell = { label: string; value: string; tone?: "buy" | "sell" | "fg" };

/**
 * A single bordered stat panel hairline-divided into cells — deliberately not
 * five separate cards. Hairlines come from a 1px gap over a line-colored bg, so
 * they stay clean however the grid wraps. Only direction-bearing metrics take
 * semantic color.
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
    <dl className="flex flex-wrap overflow-hidden rounded border border-line">
      {cells.map((c) => (
        <div
          key={c.label}
          className="-ml-px -mt-px flex min-w-[140px] flex-1 flex-col gap-1 border-l border-t border-line px-4 py-3.5"
        >
          <dt className="text-2xs uppercase tracking-wide text-faint">
            {c.label}
          </dt>
          <dd
            className={[
              "font-mono text-lg tnum",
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
