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
      <header>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          Runs
        </Link>
        <h1 className="mt-3 font-serif text-2xl font-bold tracking-tight text-fg">
          New backtest run
        </h1>
        <p className="mt-1.5 font-serif text-md italic text-muted">
          Configure the strategy, advisory panel, and risk limits, then queue
          the backtest.
        </p>
      </header>

      <div className="pt-8">
        {error && (
          <p className="border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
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
