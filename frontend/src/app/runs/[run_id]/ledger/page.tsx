"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { api, type LedgerEntry } from "@/lib/api";
import { LedgerTable } from "@/components/inspector/LedgerTable";
import { DecisionDetail } from "@/components/inspector/DecisionDetail";
import { Select } from "@/components/form/fields";
import { entryKey } from "@/lib/ledger";

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export default function LedgerPage() {
  const { run_id } = useParams<{ run_id: string }>();
  const [all, setAll] = useState<LedgerEntry[] | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [symbol, setSymbol] = useState("");
  const [date, setDate] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Full set, once: powers the filter option lists.
  useEffect(() => {
    if (!run_id) return;
    let active = true;
    api
      .getRunLedger(run_id)
      .then((list) => active && setAll(list))
      .catch((e) => active && setError(msg(e)));
    return () => {
      active = false;
    };
  }, [run_id]);

  // Display set: refetched through the contract's date/symbol query params.
  useEffect(() => {
    if (!run_id) return;
    let active = true;
    api
      .getRunLedger(run_id, { symbol: symbol || undefined, date: date || undefined })
      .then((list) => {
        if (!active) return;
        setEntries(list);
        setSelectedKey((prev) =>
          prev && list.some((e) => entryKey(e) === prev)
            ? prev
            : list[0]
              ? entryKey(list[0])
              : null,
        );
      })
      .catch((e) => active && setError(msg(e)));
    return () => {
      active = false;
    };
  }, [run_id, symbol, date]);

  const symbols = useMemo(
    () => Array.from(new Set((all ?? []).map((e) => e.symbol))).sort(),
    [all],
  );
  const dates = useMemo(
    () => Array.from(new Set((all ?? []).map((e) => e.sim_date))).sort(),
    [all],
  );
  const selected = entries.find((e) => entryKey(e) === selectedKey) ?? null;
  const filtered = symbol !== "" || date !== "";

  if (error) {
    return (
      <p className="rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
        Failed to load decisions: {error}
      </p>
    );
  }

  if (all === null) {
    return <p className="text-sm text-faint">Loading decisions…</p>;
  }

  if (all.length === 0) {
    return (
      <div className="rounded border border-dashed border-line px-4 py-16 text-center">
        <p className="text-sm text-muted">No decisions recorded yet.</p>
        <p className="mt-1 text-xs text-faint">
          The ledger fills once the backtest completes.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-2xs uppercase tracking-wide text-faint">Symbol</span>
          <Select
            value={symbol}
            onChange={setSymbol}
            options={[
              { value: "", label: "All symbols" },
              ...symbols.map((s) => ({ value: s, label: s })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-2xs uppercase tracking-wide text-faint">Date</span>
          <Select
            value={date}
            onChange={setDate}
            options={[
              { value: "", label: "All dates" },
              ...dates.map((d) => ({ value: d, label: d })),
            ]}
          />
        </div>
        <div className="ml-auto flex items-center gap-3 pb-2">
          <span className="font-mono text-xs text-faint tnum">
            {entries.length} {entries.length === 1 ? "decision" : "decisions"}
          </span>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setSymbol("");
                setDate("");
              }}
              className="text-xs text-muted transition-colors hover:text-fg"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Master / detail */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <LedgerTable
          entries={entries}
          selectedKey={selectedKey}
          onSelect={(e) => setSelectedKey(entryKey(e))}
        />
        <div className="lg:sticky lg:top-6">
          {selected ? (
            <DecisionDetail entry={selected} />
          ) : (
            <div className="rounded border border-dashed border-line px-4 py-16 text-center text-sm text-faint">
              Select a decision to inspect its chain.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
