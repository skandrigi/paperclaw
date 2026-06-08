"use client";

import { useParams } from "next/navigation";
import { useRunResult } from "@/lib/hooks";
import { MetricStrip } from "@/components/results/MetricStrip";
import { EquityChart } from "@/components/results/EquityChart";
import { money } from "@/lib/format";

export default function ResultsPage() {
  const { run_id } = useParams<{ run_id: string }>();
  const { result, error } = useRunResult(run_id);

  if (error) {
    return (
      <p className="rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
        Failed to load result: {error}
      </p>
    );
  }

  if (!result) return <ResultsSkeleton />;

  if (result.status === "error") {
    return (
      <div className="rounded border border-sell/30 bg-sell/5 px-4 py-6 text-center">
        <p className="text-sm text-sell">The backtest failed.</p>
        <p className="mt-1 text-xs text-faint">
          Check the run configuration and try again.
        </p>
      </div>
    );
  }

  if (result.status === "queued" || result.status === "running") {
    return <PendingState status={result.status} />;
  }

  if (result.equity_curve.length === 0) {
    return (
      <div className="rounded border border-dashed border-line px-4 py-16 text-center">
        <p className="text-sm text-muted">No result data for this run.</p>
      </div>
    );
  }

  const last = result.equity_curve[result.equity_curve.length - 1].equity;

  return (
    <div className="flex flex-col gap-8">
      <MetricStrip metrics={result.metrics} />

      <section className="rounded border border-line">
        <header className="flex items-baseline justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-medium text-fg">Equity curve</h2>
          <span className="font-mono text-xs text-muted tnum">
            {money(last)}
          </span>
        </header>
        <div className="px-2 py-4">
          <EquityChart data={result.equity_curve} />
        </div>
      </section>
    </div>
  );
}

function PendingState({ status }: { status: "queued" | "running" }) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-2.5 rounded border border-line bg-surface px-4 py-3">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
        <span className="text-sm text-fg">
          Backtest {status === "queued" ? "queued" : "running"}…
        </span>
        <span className="text-xs text-faint">refreshing automatically</span>
      </div>
      <ResultsSkeleton metricsOnly={false} />
    </div>
  );
}

function ResultsSkeleton({ metricsOnly = false }: { metricsOnly?: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap overflow-hidden rounded border border-line">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="-ml-px -mt-px flex min-w-[140px] flex-1 flex-col gap-2 border-l border-t border-line px-4 py-3.5"
          >
            <div className="h-2.5 w-16 rounded bg-line" />
            <div className="h-4 w-12 rounded bg-line-strong/60" />
          </div>
        ))}
      </div>
      {!metricsOnly && (
        <div className="h-[372px] rounded border border-line">
          <div className="h-full w-full animate-pulse rounded bg-surface/40" />
        </div>
      )}
    </div>
  );
}
