"use client";

import type { LedgerEntry } from "@/lib/api";
import type { components } from "@/lib/api/types";
import { riskVerdict, VERDICT_DOT, VERDICT_TEXT } from "@/lib/ledger";
import { money, num } from "@/lib/format";
import {
  Band,
  ConfidenceBar,
  ConsensusTally,
  STANCE,
  StanceChip,
  stanceOf,
} from "./primitives";

type AgentOpinion = components["schemas"]["AgentOpinion"];

const AGENT_LABEL: Record<string, string> = {
  chart: "Chart",
  news: "News",
  macro: "Macro",
};

/**
 * The case file, composed as a dossier rather than a tall rail: a header band
 * states the verdict, the strategy signal and the aggregated decision sit
 * two-up (the decision is the marigold focal point the eye lands on first),
 * the advisors testify in serif beneath, and risk and execution close it as a
 * footer. On desktop it fills one screen; the testimony scrolls inside its own
 * region only if a panel runs unusually long. On narrow widths it stacks.
 */
export function DecisionDetail({ entry }: { entry: LedgerEntry }) {
  const { aggregated, risk, fill } = entry;
  const verdict = riskVerdict(entry);
  const decision = stanceOf(aggregated.side);

  return (
    <article className="flex flex-col border-2 border-fg bg-surface shadow-paper xl:h-full xl:overflow-hidden">
      <Header entry={entry} />

      <div className="flex flex-col divide-y-2 divide-fg xl:min-h-0 xl:flex-1">
        {/* Lede: the strategy proposed (01), the system decided (03). */}
        <div className="grid shrink-0 sm:grid-cols-2 sm:divide-x sm:divide-line">
          <div className="border-b border-line px-4 py-3 sm:border-b-0">
            <Band
              index={1}
              label="Strategy signal"
              meta={
                entry.strategy_signal && (
                  <StanceChip stance={entry.strategy_signal.side} />
                )
              }
            >
              {entry.strategy_signal ? (
                <div className="space-y-1">
                  <p className="font-serif text-sm leading-snug text-fg">
                    {entry.strategy_signal.reason}
                  </p>
                  <p className="font-mono text-2xs text-faint tnum">
                    target weight{" "}
                    {num(entry.strategy_signal.target_weight * 100, 1)}%
                  </p>
                </div>
              ) : (
                <p className="font-serif text-sm italic text-faint">
                  No candidate proposed by the strategy.
                </p>
              )}
            </Band>
          </div>

          {/* Focal point: the verdict, washed in marigold and ruled at the top. */}
          <div className="bg-signal/[0.06] px-4 py-3 shadow-[inset_0_3px_0_0_rgb(var(--signal))]">
            <Band index={3} label="Aggregated decision" dotClass={decision.dot}>
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`inline-flex items-baseline gap-1.5 font-mono text-2xl font-bold uppercase leading-none tnum ${decision.text}`}
                >
                  {decision.label}
                  <span className="text-sm font-semibold text-fg">
                    × {num(aggregated.size, 0)}
                  </span>
                </span>
              </div>
              <div className="mt-2">
                <ConfidenceBar
                  value={aggregated.confidence}
                  stance={aggregated.side === "hold" ? "hold" : aggregated.side}
                />
              </div>
              <p className="mt-2 font-serif text-sm leading-snug text-fg">
                {aggregated.rationale}
              </p>
            </Band>
          </div>
        </div>

        {/* Testimony: the panel, full width, scrollable only as a last resort. */}
        <div className="px-4 py-3 xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
          <Band
            index={2}
            label={`Advisory panel · ${entry.opinions.length} agents`}
            meta={<ConsensusTally opinions={entry.opinions} />}
          >
            <div className="divide-y divide-line border-y border-line">
              {entry.opinions.map((o) => (
                <AdvisorRow key={o.agent} opinion={o} />
              ))}
            </div>
          </Band>
        </div>

        {/* Outcome: the gate ruled (04), the order filled (05). */}
        <div className="grid shrink-0 sm:grid-cols-2 sm:divide-x sm:divide-line">
          <div className="border-b border-line px-4 py-3 sm:border-b-0">
            <Band
              index={4}
              label="Risk gate"
              dotClass={VERDICT_DOT[verdict.kind]}
              meta={
                <span className={`stamp text-2xs ${VERDICT_TEXT[verdict.kind]}`}>
                  {verdict.label}
                </span>
              }
            >
              <p className="font-serif text-sm leading-snug text-fg">
                {risk.reason}
              </p>
              {verdict.kind === "capped" && (
                <p className="mt-1 font-mono text-2xs text-muted tnum">
                  {num(aggregated.size, 0)} → {num(risk.adjusted_size, 0)} sh
                </p>
              )}
            </Band>
          </div>

          <div className="px-4 py-3">
            <Band
              index={5}
              label="Execution"
              dotClass={fill ? STANCE[fill.side].dot : "bg-faint"}
              meta={
                fill ? (
                  <StanceChip stance={fill.side} />
                ) : (
                  <span className="text-2xs font-bold uppercase tracking-[0.08em] text-faint">
                    No fill
                  </span>
                )
              }
            >
              {fill ? (
                <dl className="grid grid-cols-4 gap-x-3 gap-y-0">
                  <Stat label="Qty" value={num(fill.qty, 0)} />
                  <Stat label="Price" value={money(fill.price)} />
                  <Stat label="Slip" value={num(fill.slippage, 2)} />
                  <Stat label="Comm" value={money(fill.commission)} />
                </dl>
              ) : (
                <p className="font-serif text-sm italic text-faint">
                  {verdict.kind === "vetoed"
                    ? "Blocked by the risk gate; no order sent."
                    : aggregated.side === "hold"
                      ? "Decision was to hold; no order sent."
                      : "No order filled."}
                </p>
              )}
            </Band>
          </div>
        </div>
      </div>
    </article>
  );
}

function Header({ entry }: { entry: LedgerEntry }) {
  const { fill, aggregated, portfolio } = entry;
  const verdict = riskVerdict(entry);
  const outcome = fill
    ? `${STANCE[fill.side].label} ${num(fill.qty, 0)} @ ${num(fill.price, 2)}`
    : verdict.kind === "vetoed"
      ? "No fill · vetoed"
      : aggregated.side === "hold"
        ? "No trade · held"
        : "No fill";
  return (
    <header className="shrink-0 border-b-2 border-fg px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-serif text-2xl font-bold leading-none tracking-tight text-fg">
              {entry.symbol}
            </h2>
            <span className="font-mono text-2xs text-faint tnum">
              {entry.sim_date}
            </span>
          </div>
          <p
            className={`mt-1 font-mono text-md font-semibold tnum ${fill ? STANCE[fill.side].text : "text-muted"}`}
          >
            {outcome}
          </p>
        </div>
        <dl className="flex shrink-0 gap-5 text-right font-mono tnum">
          <Portfolio label="Cash" value={money(portfolio.cash, { compact: true })} />
          <Portfolio
            label="Equity"
            value={money(portfolio.equity, { compact: true })}
          />
        </dl>
      </div>
    </header>
  );
}

function Portfolio({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-2xs font-bold uppercase tracking-[0.1em] text-faint">
        {label}
      </dt>
      <dd className="text-sm font-medium text-fg">{value}</dd>
    </div>
  );
}

/**
 * One advisor's testimony, set as a wide row so the rationale gets room: the
 * attribution (name, stance, confidence) holds a fixed left measure, the
 * quoted reasoning runs in serif to its right.
 */
function AdvisorRow({ opinion }: { opinion: AgentOpinion }) {
  const m = STANCE[opinion.stance];
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-1.5 py-2.5 first:pt-2 last:pb-2 sm:grid-cols-[160px_minmax(0,1fr)]">
      <div className="flex items-center gap-2.5 sm:flex-col sm:items-stretch sm:gap-1.5">
        <span className="w-12 shrink-0 text-xs font-bold uppercase tracking-[0.04em] text-fg sm:w-auto">
          {AGENT_LABEL[opinion.agent] ?? opinion.agent}
        </span>
        <StanceChip stance={opinion.stance} className="w-14 shrink-0 sm:w-auto" />
        <div className="min-w-0 flex-1">
          <ConfidenceBar value={opinion.confidence} stance={opinion.stance} />
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-serif text-sm italic leading-snug text-fg">
          “{opinion.rationale}”
        </p>
        <p
          className="mt-0.5 truncate font-mono text-2xs text-faint"
          title={opinion.inputs_hash}
        >
          {opinion.inputs_hash}
        </p>
      </div>
      <span className="sr-only">
        {AGENT_LABEL[opinion.agent] ?? opinion.agent} says {m.label} with{" "}
        {Math.round(opinion.confidence * 100)} percent confidence.
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-2xs font-bold uppercase tracking-[0.08em] text-faint">
        {label}
      </dt>
      <dd className="font-mono text-sm text-fg tnum">{value}</dd>
    </div>
  );
}
