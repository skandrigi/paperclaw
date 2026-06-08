"use client";

import type { LedgerEntry } from "@/lib/api";
import { entryKey, riskVerdict, VERDICT_DOT, VERDICT_TEXT } from "@/lib/ledger";
import { num } from "@/lib/format";
import { StanceChip } from "./primitives";

export function LedgerTable({
  entries,
  selectedKey,
  onSelect,
}: {
  entries: LedgerEntry[];
  selectedKey: string | null;
  onSelect: (e: LedgerEntry) => void;
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded border border-dashed border-line px-4 py-16 text-center text-sm text-muted">
        No decisions match these filters.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded border border-line">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-2xs uppercase tracking-wide text-faint">
            <Th className="pl-4">Date</Th>
            <Th>Symbol</Th>
            <Th>Signal</Th>
            <Th>Decision</Th>
            <Th>Risk</Th>
            <Th className="pr-4 text-right">Fill</Th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => {
            const key = entryKey(e);
            const selected = key === selectedKey;
            const v = riskVerdict(e);
            return (
              <tr
                key={key}
                role="button"
                tabIndex={0}
                aria-selected={selected}
                onClick={() => onSelect(e)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    onSelect(e);
                  }
                }}
                className={[
                  "cursor-pointer border-b border-line/70 transition-colors last:border-0",
                  "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent",
                  selected ? "bg-raised" : "hover:bg-surface",
                ].join(" ")}
              >
                <td className="relative py-2.5 pl-4 pr-3">
                  {selected && (
                    <span className="absolute bottom-1 left-0 top-1 w-0.5 rounded-full bg-accent" />
                  )}
                  <span className="font-mono text-xs text-muted tnum">
                    {e.sim_date}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <span className="font-mono text-sm font-medium text-fg">
                    {e.symbol}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  {e.strategy_signal ? (
                    <StanceChip stance={e.strategy_signal.side} />
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2">
                    <StanceChip stance={e.aggregated.side} />
                    <span className="font-mono text-2xs text-faint tnum">
                      {Math.round(e.aggregated.confidence * 100)}%
                    </span>
                  </div>
                </td>
                <td className="py-2.5 pr-3">
                  <span className={`inline-flex items-center gap-1.5 text-xs ${VERDICT_TEXT[v.kind]}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${VERDICT_DOT[v.kind]}`} />
                    {v.label}
                  </span>
                </td>
                <td className="py-2.5 pr-4 text-right">
                  {e.fill ? (
                    <span className="font-mono text-xs text-fg tnum">
                      {num(e.fill.qty, 0)} @ {num(e.fill.price, 2)}
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th className={`py-2.5 pr-3 text-left font-medium ${className}`}>{children}</th>
  );
}
