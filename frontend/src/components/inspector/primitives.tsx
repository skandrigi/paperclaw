import type { components } from "@/lib/api/types";

type Stance = components["schemas"]["Stance"]; // buy | hold | sell
type DecisionSide = components["schemas"]["DecisionSide"]; // buy | sell | hold

type StanceMeta = {
  label: string;
  text: string; // text color class
  dot: string; // solid bg class
  box: string; // boxed-tag border tint
  bar: string; // confidence fill class
  icon: "up" | "flat" | "down";
};

export const STANCE: Record<Stance, StanceMeta> = {
  buy: {
    label: "Buy",
    text: "text-buy",
    dot: "bg-buy",
    box: "border-buy/40",
    bar: "bg-buy",
    icon: "up",
  },
  hold: {
    label: "Hold",
    text: "text-muted",
    dot: "bg-hold",
    box: "border-hold/40",
    bar: "bg-hold",
    icon: "flat",
  },
  sell: {
    label: "Sell",
    text: "text-sell",
    dot: "bg-sell",
    box: "border-sell/40",
    bar: "bg-sell",
    icon: "down",
  },
};

export function stanceOf(s: DecisionSide): StanceMeta {
  return STANCE[s as Stance];
}

function StanceIcon({ kind }: { kind: StanceMeta["icon"] }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
      {kind === "up" && <path d="M12 19V5M6 11l6-6 6 6" />}
      {kind === "down" && <path d="M12 5v14M6 13l6 6 6-6" />}
      {kind === "flat" && <path d="M5 12h14" />}
    </svg>
  );
}

/**
 * Stance readout: mono small caps + direction glyph, set in the semantic
 * color. Bare for dense tables; `boxed` adds a 1px tag border for emphasis.
 */
export function StanceChip({
  stance,
  boxed = false,
  className = "",
}: {
  stance: Stance | DecisionSide;
  boxed?: boolean;
  className?: string;
}) {
  const m = STANCE[stance as Stance];
  return (
    <span
      className={[
        "inline-flex items-center gap-1 font-mono text-2xs font-medium uppercase tracking-[0.08em]",
        m.text,
        boxed ? `border px-1.5 py-0.5 ${m.box}` : "",
        className,
      ].join(" ")}
    >
      <StanceIcon kind={m.icon} />
      {m.label}
    </span>
  );
}

/** Segmented confidence meter: ten square cells, read like an instrument. */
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
  const filled = Math.max(value > 0 ? 1 : 0, Math.round(value * 10));
  return (
    <div
      className="flex items-center gap-2"
      role="img"
      aria-label={`Confidence ${pct} percent`}
    >
      <div className="flex h-1.5 flex-1 gap-px" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, i) => (
          <span
            key={i}
            className={`min-w-0 flex-1 ${i < filled ? STANCE[stance].bar : "bg-line"}`}
          />
        ))}
      </div>
      {showValue && (
        <span className="w-9 shrink-0 text-right font-mono text-2xs text-muted tnum">
          {pct}%
        </span>
      )}
    </div>
  );
}

/**
 * One stage in the decision pipeline. The pipeline is a true sequence
 * (signal -> panel -> decision -> risk -> execution), so each stage carries
 * its index in the margin, joined by a hairline rule.
 */
export function RailStage({
  index,
  label,
  meta,
  dotClass = "bg-line-strong",
  isLast = false,
  children,
}: {
  index: number;
  label: string;
  meta?: React.ReactNode;
  dotClass?: string;
  isLast?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0">
      <div className="flex flex-col items-center pt-px">
        <span className="font-mono text-2xs text-faint tnum">
          {String(index).padStart(2, "0")}
        </span>
        {!isLast && <span className="mt-2 w-px flex-1 bg-line" aria-hidden="true" />}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1.5">
          <h3 className="flex items-center gap-2 font-mono text-2xs font-medium uppercase tracking-[0.08em] text-muted">
            <span className={`h-1.5 w-1.5 shrink-0 ${dotClass}`} aria-hidden="true" />
            {label}
          </h3>
          {meta && <div className="shrink-0">{meta}</div>}
        </div>
        <div className="mt-2.5">{children}</div>
      </div>
    </section>
  );
}
