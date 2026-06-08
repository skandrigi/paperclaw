import type { components } from "@/lib/api/types";

type Stance = components["schemas"]["Stance"]; // buy | hold | sell
type DecisionSide = components["schemas"]["DecisionSide"]; // buy | sell | hold

type StanceMeta = {
  label: string;
  text: string; // text color class
  dot: string; // solid bg class
  soft: string; // chip bg+text
  bar: string; // confidence fill class
  icon: "up" | "flat" | "down";
};

export const STANCE: Record<Stance, StanceMeta> = {
  buy: {
    label: "Buy",
    text: "text-buy",
    dot: "bg-buy",
    soft: "bg-buy/12 text-buy",
    bar: "bg-buy",
    icon: "up",
  },
  hold: {
    label: "Hold",
    text: "text-muted",
    dot: "bg-hold",
    soft: "bg-hold/15 text-muted",
    bar: "bg-hold",
    icon: "flat",
  },
  sell: {
    label: "Sell",
    text: "text-sell",
    dot: "bg-sell",
    soft: "bg-sell/12 text-sell",
    bar: "bg-sell",
    icon: "down",
  },
};

export function stanceOf(s: DecisionSide): StanceMeta {
  return STANCE[s as Stance];
}

function StanceIcon({ kind }: { kind: StanceMeta["icon"] }) {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "up" && <path d="M12 19V5M6 11l6-6 6 6" />}
      {kind === "down" && <path d="M12 5v14M6 13l6 6 6-6" />}
      {kind === "flat" && <path d="M5 12h14" />}
    </svg>
  );
}

export function StanceChip({
  stance,
  className = "",
}: {
  stance: Stance | DecisionSide;
  className?: string;
}) {
  const m = STANCE[stance as Stance];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${m.soft} ${className}`}
    >
      <StanceIcon kind={m.icon} />
      {m.label}
    </span>
  );
}

export function ConfidenceBar({
  value,
  stance,
  showValue = true,
}: {
  value: number;
  stance: Stance;
  showValue?: boolean;
}) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full rounded-full ${STANCE[stance].bar}`}
          style={{ width: `${Math.max(2, pct)}%` }}
        />
      </div>
      {showValue && (
        <span className="w-9 shrink-0 text-right font-mono text-2xs text-muted tnum">
          {pct}%
        </span>
      )}
    </div>
  );
}

/** One stage in the vertical decision pipeline, with a connector + status dot. */
export function RailStage({
  label,
  meta,
  dotClass = "bg-line-strong",
  isLast = false,
  children,
}: {
  label: string;
  meta?: React.ReactNode;
  dotClass?: string;
  isLast?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative pl-8 pb-6 last:pb-0">
      {!isLast && (
        <span className="absolute bottom-1 left-[7px] top-4 w-px bg-line" aria-hidden="true" />
      )}
      <span
        className={`absolute left-0 top-[3px] h-3.5 w-3.5 rounded-full ring-4 ring-bg ${dotClass}`}
        aria-hidden="true"
      />
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-2xs font-semibold uppercase tracking-wide text-faint">
          {label}
        </h3>
        {meta && <div className="shrink-0">{meta}</div>}
      </div>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}
