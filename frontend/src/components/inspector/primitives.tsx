import type { components } from "@/lib/api/types";

type Stance = components["schemas"]["Stance"]; // buy | hold | sell
type DecisionSide = components["schemas"]["DecisionSide"]; // buy | sell | hold
type AgentOpinion = components["schemas"]["AgentOpinion"];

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
    box: "border-buy",
    bar: "bg-buy",
    icon: "up",
  },
  hold: {
    label: "Hold",
    text: "text-muted",
    dot: "bg-hold",
    box: "border-hold",
    bar: "bg-hold",
    icon: "flat",
  },
  sell: {
    label: "Sell",
    text: "text-sell",
    dot: "bg-sell",
    box: "border-sell",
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
 * Stance readout: bold small caps + direction glyph, set in the semantic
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
        "inline-flex items-center gap-1 text-2xs font-bold uppercase tracking-[0.08em]",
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

/**
 * Segmented confidence gauge: ten square cells read like a charging meter.
 * Cells light up left to right on mount (reduced motion snaps to filled).
 */
export function ConfidenceBar({
  value,
  stance,
  showValue = true,
  animate = true,
}: {
  value: number;
  stance: Stance;
  showValue?: boolean;
  animate?: boolean;
}) {
  const pct = Math.round(value * 100);
  const filled = Math.max(value > 0 ? 1 : 0, Math.round(value * 10));
  return (
    <div
      className="flex items-center gap-2"
      role="img"
      aria-label={`Confidence ${pct} percent`}
    >
      <div className="flex h-2.5 flex-1 gap-px" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, i) => {
          const on = i < filled;
          return (
            <span
              key={i}
              style={animate && on ? ({ "--cell-i": i } as React.CSSProperties) : undefined}
              className={[
                "min-w-0 flex-1 origin-bottom",
                on ? STANCE[stance].bar : "bg-line",
                animate && on ? "animate-cell" : "",
              ].join(" ")}
            />
          );
        })}
      </div>
      {showValue && (
        <span className="w-9 shrink-0 text-right font-mono text-2xs font-medium text-muted tnum">
          {pct}%
        </span>
      )}
    </div>
  );
}

/**
 * Consensus readout for the advisory panel: a proportional bar that draws in
 * across buy/hold/sell, plus a tallied count and a one-word read on whether
 * the panel agrees. Makes agreement and disagreement legible at a glance.
 */
export function ConsensusTally({ opinions }: { opinions: AgentOpinion[] }) {
  const counts = { buy: 0, hold: 0, sell: 0 };
  for (const o of opinions) counts[o.stance] += 1;
  const total = opinions.length || 1;
  const order: Stance[] = ["buy", "hold", "sell"];
  const present = order.filter((s) => counts[s] > 0);
  const top = Math.max(counts.buy, counts.hold, counts.sell);
  const read =
    present.length === 1 ? "Unanimous" : top === total - top ? "Split" : "Majority";

  return (
    <div className="flex items-center gap-2.5">
      <span className="font-mono text-2xs font-bold uppercase tracking-[0.08em] text-faint">
        {read}
      </span>
      <div className="flex h-2.5 w-24 overflow-hidden bg-line" aria-hidden="true">
        <div className="animate-draw flex h-full w-full gap-px">
          {present.map((s) => (
            <span
              key={s}
              className={STANCE[s].bar}
              style={{ width: `${(counts[s] / total) * 100}%` }}
            />
          ))}
        </div>
      </div>
      <span className="font-mono text-2xs text-muted tnum">
        {order
          .filter((s) => counts[s] > 0)
          .map((s) => `${counts[s]}${STANCE[s].label[0]}`)
          .join(" ")}
      </span>
    </div>
  );
}

/**
 * One labeled stage of the dossier. The decision pipeline is a true sequence
 * (signal -> panel -> decision -> risk -> execution), so each band carries a
 * compact two-digit index; bands settle in order on selection.
 */
export function Band({
  index,
  label,
  meta,
  dotClass = "bg-line-strong",
  className = "",
  children,
}: {
  index: number;
  label: string;
  meta?: React.ReactNode;
  dotClass?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{ "--band-i": index } as React.CSSProperties}
      className={["animate-band flex min-h-0 flex-col", className].join(" ")}
    >
      <div className="flex items-baseline justify-between gap-2.5">
        <h3 className="flex items-center gap-1.5 text-2xs font-bold uppercase tracking-[0.12em] text-muted">
          <span className="font-mono text-faint tnum">
            {String(index).padStart(2, "0")}
          </span>
          <span className={`h-1.5 w-1.5 shrink-0 ${dotClass}`} aria-hidden="true" />
          {label}
        </h3>
        {meta && <div className="min-w-0 shrink-0">{meta}</div>}
      </div>
      <div className="mt-2 min-h-0">{children}</div>
    </section>
  );
}
