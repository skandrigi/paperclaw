"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type StrategyInfo } from "@/lib/api";
import { RunForm } from "@/components/runform/RunForm";

export default function NewRunPage() {
  const [strategies, setStrategies] = useState<StrategyInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listStrategies()
      .then(setStrategies)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <header className="border-b border-line pb-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          Runs
        </Link>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-fg">
          New backtest run
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure the strategy, advisory panel, and risk limits, then queue the
          backtest.
        </p>
      </header>

      <div className="pt-8">
        {error && (
          <p className="rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
            Failed to load strategies: {error}
          </p>
        )}
        {!error && strategies === null && (
          <p className="text-sm text-faint">Loading strategies…</p>
        )}
        {strategies && <RunForm strategies={strategies} />}
      </div>
    </div>
  );
}
