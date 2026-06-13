"use client";

import { useParams } from "next/navigation";
import { useRunResult } from "@/lib/hooks";
import { MetricStrip } from "@/components/results/MetricStrip";
import { EquityChart } from "@/components/results/EquityChart";
import { longDate, money } from "@/lib/format";

export default function ResultsPage() {
  const { run_id } = useParams<{ run_id: string }>();
  const { result, error } = useRunResult(run_id);

  if (error) {
    return (
      <p className="border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
        Failed to load result: {error}
      </p>
    );
  }

  if (!result) return <ResultsSkeleton />;

  if (result.status === "error") {
    return (
      <div className="border-2 border-sell bg-sell/5 px-4 py-6 text-center">
        <p className="text-sm font-medium text-sell">The backtest failed.</p>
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
      <div className="border border-dashed border-line-strong px-4 py-16 text-center">
        <p className="font-serif text-md italic text-muted">
          No result data for this run.
        </p>
      </div>
    );
  }

  const first = result.equity_curve[0];
  const last = result.equity_curve[result.equity_curve.length - 1];

  return (
    <div className="flex flex-col gap-9">
      <MetricStrip metrics={result.metrics} />

      <section>
        <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3">
          <h2 className="font-serif text-lg font-semibold text-fg">
            Equity curve
          </h2>
          <span className="inline-flex items-baseline gap-2 font-mono text-sm tnum">
            <span className="h-1.5 w-1.5 bg-signal" aria-hidden="true" />
            <span className="text-fg">{money(last.equity)}</span>
          </span>
        </header>
        <div className="border-2 border-fg bg-surface px-4 py-4 shadow-paper">
          <EquityChart data={result.equity_curve} />
        </div>
        <p className="pt-2 font-mono text-2xs text-faint tnum">
          Fig. 1 · Portfolio equity, {longDate(first.date)} to{" "}
          {longDate(last.date)}. Dotted line marks starting capital.
        </p>
      </section>
    </div>
  );
}

function PendingState({ status }: { status: "queued" | "running" }) {
  return (
    <div className="flex flex-col gap-9">
      <div className="flex items-center gap-2.5 border border-line bg-surface px-4 py-3">
        <span className="h-1.5 w-1.5 animate-pulse bg-signal" />
        <span className="text-sm font-medium text-fg">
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
    <div className="flex flex-col gap-9">
      <div className="flex flex-wrap gap-px border-y-[3px] border-fg bg-line">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex min-w-[150px] flex-1 flex-col gap-2 bg-bg px-4 py-4"
          >
            <div className="h-2.5 w-16 bg-line" />
            <div className="h-5 w-12 bg-line-strong/60" />
          </div>
        ))}
      </div>
      {!metricsOnly && (
        <div className="h-[372px] border-y border-line">
          <div className="h-full w-full animate-pulse bg-surface/60" />
        </div>
      )}
    </div>
  );
}
