"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, type RunDetail } from "@/lib/api";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function RunDetailPage() {
  const { run_id } = useParams<{ run_id: string }>();
  const [run, setRun] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!run_id) return;
    api
      .getRun(run_id)
      .then(setRun)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  }, [run_id]);

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        Runs
      </Link>

      {error && (
        <p className="mt-4 rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
          {error}
        </p>
      )}

      {!error && !run && <p className="mt-6 text-sm text-faint">Loading run…</p>}

      {run && (
        <>
          <header className="mt-2 flex items-start justify-between gap-4 border-b border-line pb-5">
            <div className="min-w-0">
              <h1 className="text-lg font-semibold tracking-tight text-fg">
                {run.name}
              </h1>
              <p className="mt-1 font-mono text-2xs text-faint">{run.id}</p>
            </div>
            <StatusBadge status={run.status} />
          </header>

          <dl className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-2">
            <Row label="Window">
              <span className="font-mono text-sm text-fg">
                {run.start_date} → {run.end_date}
              </span>
            </Row>
            <Row label="Starting capital">
              <span className="font-mono text-sm text-fg tnum">
                ${run.starting_capital.toLocaleString()}
              </span>
            </Row>
            <Row label="Strategy">
              <span className="text-sm text-fg">{run.strategy.type}</span>
              <ParamList params={run.strategy.params} />
            </Row>
            <Row label="Aggregator">
              <span className="text-sm text-fg">{run.aggregator.type}</span>
              {run.aggregator.weights && (
                <ParamList params={run.aggregator.weights} />
              )}
            </Row>
            <Row label="Universe">
              <div className="flex flex-wrap gap-1.5">
                {run.universe.map((s) => (
                  <span
                    key={s}
                    className="rounded bg-surface px-1.5 py-0.5 font-mono text-2xs text-muted"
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
                    className="rounded bg-accent/10 px-1.5 py-0.5 text-2xs text-accent"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </Row>
            <Row label="Risk limits">
              <span className="font-mono text-sm text-fg tnum">
                pos ≤ {pct(run.risk.max_position_pct)} · dd ≤{" "}
                {pct(run.risk.max_drawdown_pct)} ·{" "}
                {run.risk.long_only ? "long-only" : "long/short"}
              </span>
            </Row>
          </dl>

          <p className="mt-10 border-t border-line pt-5 text-xs text-faint">
            Results dashboard and the decision ledger for this run arrive in the
            next checkpoints.
          </p>
        </>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="text-2xs uppercase tracking-wide text-faint">{label}</dt>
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

const pct = (n: number) => `${Math.round(n * 100)}%`;
