"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type RunSummary } from "@/lib/api";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function RunsPage() {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listRuns()
      .then(setRuns)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-fg">
            Runs
            {runs && (
              <span className="ml-3 align-middle font-mono text-sm font-normal text-faint tnum">
                {runs.length}
              </span>
            )}
          </h1>
          <p className="mt-1.5 font-serif text-md italic text-muted">
            Backtest runs and their status.
          </p>
        </div>
        <Link
          href="/runs/new"
          className="inline-flex items-center gap-2 bg-signal px-4 py-2 text-sm font-bold uppercase tracking-[0.04em] text-on-signal transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          New run
        </Link>
      </header>

      {error && (
        <p className="mt-8 border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
          Failed to load runs: {error}
        </p>
      )}

      {!error && runs === null && (
        <p className="mt-8 text-sm text-faint">Loading runs…</p>
      )}

      {runs && runs.length === 0 && (
        <div className="mt-10 flex flex-col items-center gap-3 border border-dashed border-line-strong py-16 text-center">
          <p className="font-serif text-md italic text-muted">
            Nothing on the ledger yet.
          </p>
          <Link
            href="/runs/new"
            className="text-sm font-semibold text-accent underline decoration-2 underline-offset-4 transition-opacity hover:opacity-80"
          >
            Configure your first backtest
          </Link>
        </div>
      )}

      {runs && runs.length > 0 && (
        <ul className="mt-7 border-t-[3px] border-fg">
          {runs.map((r) => (
            <li key={r.run_id} className="border-b border-line">
              <Link
                href={`/runs/${r.run_id}`}
                className="group flex items-baseline justify-between gap-4 py-4 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                <div className="min-w-0 px-2">
                  <div className="truncate font-serif text-lg font-semibold text-fg group-hover:underline group-hover:decoration-signal group-hover:decoration-2 group-hover:underline-offset-4">
                    {r.name}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-2xs text-faint">
                    {r.run_id}
                  </div>
                </div>
                <span className="shrink-0 px-2">
                  <StatusBadge status={r.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
