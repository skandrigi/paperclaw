import type { RunDetail } from "@/lib/api";

type Status = RunDetail["status"];

const STYLES: Record<Status, { dot: string; text: string; label: string }> = {
  done: { dot: "bg-buy", text: "text-buy", label: "Done" },
  running: { dot: "bg-accent animate-pulse", text: "text-accent", label: "Running" },
  queued: { dot: "bg-faint", text: "text-muted", label: "Queued" },
  error: { dot: "bg-sell", text: "text-sell", label: "Error" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STYLES[status];
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-2xs font-medium uppercase tracking-[0.08em]">
      <span className={`h-1.5 w-1.5 ${s.dot}`} aria-hidden="true" />
      <span className={s.text}>{s.label}</span>
    </span>
  );
}
