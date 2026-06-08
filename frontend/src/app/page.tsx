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
      <header className="flex items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-fg">
            Runs
            {runs && (
              <span className="ml-2 font-mono text-sm font-normal text-faint tnum">
                {runs.length}
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Backtest runs and their status.
          </p>
        </div>
        <Link
          href="/runs/new"
          className="inline-flex items-center gap-1.5 rounded border border-line bg-raised px-3 py-1.5 text-sm text-fg transition-colors hover:border-line-strong"
        >
          <span className="text-accent">+</span> New run
        </Link>
      </header>

      {error && (
        <p className="mt-6 rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
          Failed to load runs: {error}
        </p>
      )}

      {!error && runs === null && (
        <p className="mt-6 text-sm text-faint">Loading runs…</p>
      )}

      {runs && runs.length === 0 && (
        <div className="mt-10 flex flex-col items-center gap-3 rounded border border-dashed border-line py-16 text-center">
          <p className="text-sm text-muted">No runs yet.</p>
          <Link
            href="/runs/new"
            className="text-sm text-accent transition-opacity hover:opacity-80"
          >
            Configure your first backtest →
          </Link>
        </div>
      )}

      {runs && runs.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {runs.map((r) => (
            <li key={r.run_id}>
              <Link
                href={`/runs/${r.run_id}`}
                className="flex items-center justify-between gap-4 rounded px-2 py-3.5 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm text-fg">{r.name}</div>
                  <div className="mt-0.5 truncate font-mono text-2xs text-faint">
                    {r.run_id}
                  </div>
                </div>
                <StatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
