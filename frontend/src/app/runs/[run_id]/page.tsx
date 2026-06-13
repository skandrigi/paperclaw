"use client";

import { useParams } from "next/navigation";
import { useRun } from "@/lib/hooks";
import { money, pct } from "@/lib/format";

export default function RunOverviewPage() {
  const { run_id } = useParams<{ run_id: string }>();
  const { run } = useRun(run_id);

  if (!run) return <p className="text-sm text-faint">Loading…</p>;

  return (
    <dl className="grid grid-cols-1 gap-x-10 gap-y-7 sm:grid-cols-2">
      <Row label="Window">
        <span className="font-mono text-sm text-fg">
          {run.start_date} → {run.end_date}
        </span>
      </Row>
      <Row label="Starting capital">
        <span className="font-mono text-sm text-fg tnum">
          {money(run.starting_capital, { compact: false })}
        </span>
      </Row>
      <Row label="Strategy">
        <span className="text-sm font-medium text-fg">{run.strategy.type}</span>
        <ParamList params={run.strategy.params} />
      </Row>
      <Row label="Aggregator">
        <span className="text-sm font-medium text-fg">{run.aggregator.type}</span>
        {run.aggregator.weights && <ParamList params={run.aggregator.weights} />}
      </Row>
      <Row label="Universe">
        <div className="flex flex-wrap gap-1.5">
          {run.universe.map((s) => (
            <span
              key={s}
              className="border border-line bg-surface px-1.5 py-0.5 font-mono text-2xs text-muted"
            >
              {s}
            </span>
          ))}
        </div>
      </Row>
      <Row label="Advisors">
        <div className="flex flex-wrap gap-1.5">
          {run.advisors_enabled.map((a) => (
            <span
              key={a}
              className="bg-signal/20 px-1.5 py-0.5 text-2xs font-bold uppercase tracking-[0.06em] text-accent"
            >
              {a}
            </span>
          ))}
        </div>
      </Row>
      <Row label="Risk limits">
        <span className="font-mono text-sm text-fg tnum">
          pos ≤ {pct(run.risk.max_position_pct, 0)} · dd ≤{" "}
          {pct(run.risk.max_drawdown_pct, 0)} ·{" "}
          {run.risk.long_only ? "long-only" : "long/short"}
        </span>
      </Row>
    </dl>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2.5">
      <dt className="text-2xs font-bold uppercase tracking-[0.1em] text-faint">
        {label}
      </dt>
      <dd className="flex flex-col gap-1.5">{children}</dd>
    </div>
  );
}

function ParamList({ params }: { params: Record<string, unknown> }) {
  const entries = Object.entries(params);
  if (entries.length === 0) return null;
  return (
    <span className="font-mono text-xs text-muted tnum">
      {entries.map(([k, v]) => `${k}: ${String(v)}`).join("  ·  ")}
    </span>
  );
}
