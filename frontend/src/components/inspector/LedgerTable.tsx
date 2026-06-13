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
      <div className="border border-dashed border-line-strong px-4 py-16 text-center">
        <p className="font-serif text-md italic text-muted">
          No decisions match these filters.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-sm">
        <thead className="sticky top-0 z-raised bg-bg">
          <tr className="border-b-2 border-fg text-2xs font-bold uppercase tracking-[0.1em] text-muted">
            <th className="w-[18px] bg-bg" aria-hidden="true" />
            <Th>Date</Th>
            <Th>Symbol</Th>
            <Th>Signal</Th>
            <Th>Decision</Th>
            <Th className="text-right">Conf</Th>
            <Th>Risk</Th>
            <Th className="pr-1 text-right">Fill</Th>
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
                tabIndex={0}
                aria-current={selected || undefined}
                onClick={() => onSelect(e)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    onSelect(e);
                  }
                }}
                className={[
                  "cursor-pointer border-b border-line/80 transition-colors last:border-0",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  selected ? "bg-signal/15" : "hover:bg-surface",
                ].join(" ")}
              >
                {/* Index pointer: the editor's mark for the row under review. */}
                <td className="py-2 pl-0.5 font-mono text-xs font-bold text-accent">
                  {selected ? <span aria-hidden="true">→</span> : null}
                </td>
                <td className="py-2 pr-3">
                  <span className="font-mono text-xs text-muted tnum">
                    {e.sim_date}
                  </span>
                </td>
                <td className="py-2 pr-3">
                  <span className="font-mono text-sm font-semibold text-fg">
                    {e.symbol}
                  </span>
                </td>
                <td className="py-2 pr-3">
                  {e.strategy_signal ? (
                    <StanceChip stance={e.strategy_signal.side} />
                  ) : (
                    <Blank />
                  )}
                </td>
                <td className="py-2 pr-3">
                  <StanceChip stance={e.aggregated.side} />
                </td>
                <td className="py-2 pr-3 text-right">
                  <span className="font-mono text-xs text-muted tnum">
                    {Math.round(e.aggregated.confidence * 100)}%
                  </span>
                </td>
                <td className="py-2 pr-3">
                  <span
                    className={`inline-flex items-center gap-1.5 text-2xs font-bold uppercase tracking-[0.08em] ${VERDICT_TEXT[v.kind]}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 ${VERDICT_DOT[v.kind]}`}
                      aria-hidden="true"
                    />
                    {v.label}
                  </span>
                </td>
                <td className="py-2 pr-1 text-right">
                  {e.fill ? (
                    <span className="font-mono text-xs text-fg tnum">
                      {num(e.fill.qty, 0)} @ {num(e.fill.price, 2)}
                    </span>
                  ) : (
                    <Blank />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Blank() {
  return (
    <span className="font-mono text-xs text-faint" aria-label="none">
      ··
    </span>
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
    <th className={`bg-bg py-2 pr-2.5 text-left font-bold ${className}`}>
      {children}
    </th>
  );
}
