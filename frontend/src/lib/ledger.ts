import type { LedgerEntry } from "@/lib/api";

export function entryKey(e: LedgerEntry): string {
  return `${e.sim_date}__${e.symbol}`;
}

export type RiskVerdict = {
  kind: "approved" | "capped" | "vetoed" | "none";
  label: string;
};

/** Derive the risk gate's outcome for display. */
export function riskVerdict(e: LedgerEntry): RiskVerdict {
  const r = e.risk;
  if (r.vetoed) return { kind: "vetoed", label: "Vetoed" };
  if (r.approved && e.aggregated.side !== "hold" && r.adjusted_size < e.aggregated.size)
    return { kind: "capped", label: "Capped" };
  if (r.approved) return { kind: "approved", label: "Approved" };
  return { kind: "none", label: "No action" };
}

export const VERDICT_DOT: Record<RiskVerdict["kind"], string> = {
  approved: "bg-buy",
  capped: "bg-accent",
  vetoed: "bg-sell",
  none: "bg-faint",
};

export const VERDICT_TEXT: Record<RiskVerdict["kind"], string> = {
  approved: "text-buy",
  capped: "text-accent",
  vetoed: "text-sell",
  none: "text-faint",
};
