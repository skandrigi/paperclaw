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
      <p className="border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
        Failed to load decisions: {error}
      </p>
    );
  }

  if (all === null) {
    return <p className="text-sm text-faint">Loading decisions…</p>;
  }

  if (all.length === 0) {
    return (
      <div className="border border-dashed border-line-strong px-4 py-16 text-center">
        <p className="font-serif text-md italic text-muted">
          No decisions recorded yet.
        </p>
        <p className="mt-1 text-xs text-faint">
          The ledger fills once the backtest completes.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-4 xl:h-full xl:min-h-0 xl:pb-0">
      {/* Filter toolbar: the edition bar. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2.5 border-y border-line py-2">
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="filter-symbol"
            className="text-2xs font-bold uppercase tracking-[0.1em] text-muted"
          >
            Symbol
          </label>
          <div className="w-[136px]">
            <Select
              id="filter-symbol"
              value={symbol}
              onChange={setSymbol}
              options={[
                { value: "", label: "All symbols" },
                ...symbols.map((s) => ({ value: s, label: s })),
              ]}
            />
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="filter-date"
            className="text-2xs font-bold uppercase tracking-[0.1em] text-muted"
          >
            Date
          </label>
          <div className="w-[136px]">
            <Select
              id="filter-date"
              value={date}
              onChange={setDate}
              options={[
                { value: "", label: "All dates" },
                ...dates.map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-4">
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setSymbol("");
                setDate("");
              }}
              className="text-xs font-semibold text-muted underline decoration-line-strong decoration-2 underline-offset-4 transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Clear filters
            </button>
          )}
          <span className="text-2xs font-bold uppercase tracking-[0.1em] text-muted tnum">
            {entries.length} {entries.length === 1 ? "decision" : "decisions"}
          </span>
        </div>
      </div>

      {/*
        Master / detail. Below xl the ledger and dossier stack and the page
        scrolls. From xl up the work area is pinned to the viewport: the ledger
        scrolls inside its own column, the dossier fills the height beside it,
        and the page itself does not scroll (the one-screen guarantee).
      */}
      <div className="flex flex-col gap-6 xl:grid xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_640px] xl:gap-0">
        <div className="min-w-0 xl:min-h-0 xl:overflow-y-auto xl:pr-6">
          <LedgerTable
            entries={entries}
            selectedKey={selectedKey}
            onSelect={(e) => setSelectedKey(entryKey(e))}
          />
        </div>
        <div className="min-h-0 xl:border-l xl:border-line xl:pl-6">
          {selected ? (
            // Keyed by entry so the new case file settles onto the page.
            <div key={selectedKey} className="animate-settle xl:h-full">
              <DecisionDetail entry={selected} />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center border border-dashed border-line-strong px-4 py-16 text-center">
              <p className="font-serif text-md italic text-muted">
                Select a decision to inspect its chain.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
