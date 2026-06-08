"use client";

import { useEffect, useState } from "react";
import { api, type StrategyInfo } from "@/lib/api/client";

export default function Home() {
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
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-2xl font-semibold">Paperclaw</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Multi-agent paper-trading backtest simulator
      </p>

      <h2 className="mt-8 text-lg font-medium">Strategies</h2>

      {error && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Failed to load strategies: {error}
        </p>
      )}

      {!error && strategies === null && (
        <p className="mt-4 text-sm text-neutral-500">Loading…</p>
      )}

      {strategies && (
        <ul className="mt-4 space-y-3">
          {strategies.map((s) => (
            <li
              key={s.type}
              className="rounded-lg border border-neutral-200 bg-white p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{s.name}</span>
                <code className="text-xs text-neutral-500">{s.type}</code>
              </div>
              <p className="mt-1 text-sm text-neutral-600">{s.description}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
