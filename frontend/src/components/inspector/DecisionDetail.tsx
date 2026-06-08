"use client";

import type { LedgerEntry } from "@/lib/api";
import type { components } from "@/lib/api/types";
import { riskVerdict, VERDICT_DOT, VERDICT_TEXT } from "@/lib/ledger";
import { money, num } from "@/lib/format";
import {
  ConfidenceBar,
  RailStage,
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

export function DecisionDetail({ entry }: { entry: LedgerEntry }) {
  const { aggregated, risk, fill } = entry;
  const verdict = riskVerdict(entry);
  const decision = stanceOf(aggregated.side);

  return (
    <div className="rounded border border-line bg-surface">
      <Header entry={entry} />
      <div className="px-5 py-5">
        {/* 1. Strategy signal */}
        <RailStage
          label="Strategy signal"
          meta={
            entry.strategy_signal && (
              <StanceChip stance={entry.strategy_signal.side} />
            )
          }
        >
          {entry.strategy_signal ? (
            <div className="space-y-1.5">
              <p className="text-sm text-fg">{entry.strategy_signal.reason}</p>
              <p className="font-mono text-2xs text-faint tnum">
                target weight {num(entry.strategy_signal.target_weight * 100, 1)}%
              </p>
            </div>
          ) : (
            <p className="text-sm text-faint">
              No candidate proposed by the strategy.
            </p>
          )}
        </RailStage>

        {/* 2. Advisory panel */}
        <RailStage
          label={`Advisory panel · ${entry.opinions.length} agents`}
          meta={<Tally opinions={entry.opinions} />}
        >
          <div className="flex flex-wrap gap-2.5">
            {entry.opinions.map((o) => (
              <AdvisorCard key={o.agent} opinion={o} />
            ))}
          </div>
        </RailStage>

        {/* 3. Aggregated decision */}
        <RailStage label="Aggregated decision" dotClass={decision.dot}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className={`text-md font-semibold ${decision.text}`}>
              {decision.label}
            </span>
            <span className="font-mono text-xs text-muted tnum">
              size {num(aggregated.size, 0)}
            </span>
            <div className="min-w-[120px] flex-1">
              <ConfidenceBar
                value={aggregated.confidence}
                stance={aggregated.side === "hold" ? "hold" : aggregated.side}
              />
            </div>
          </div>
          <p className="mt-2.5 text-sm text-fg">{aggregated.rationale}</p>
        </RailStage>

        {/* 4. Risk gate */}
        <RailStage
          label="Risk gate"
          dotClass={VERDICT_DOT[verdict.kind]}
          meta={
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${VERDICT_TEXT[verdict.kind]}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${VERDICT_DOT[verdict.kind]}`} />
              {verdict.label}
            </span>
          }
        >
          <p className="text-sm text-fg">{risk.reason}</p>
          {verdict.kind === "capped" && (
            <p className="mt-1.5 font-mono text-2xs text-muted tnum">
              {num(aggregated.size, 0)} → {num(risk.adjusted_size, 0)} sh
            </p>
          )}
        </RailStage>

        {/* 5. Execution */}
        <RailStage
          label="Execution"
          isLast
          dotClass={fill ? STANCE[fill.side].dot : "bg-faint"}
          meta={
            fill ? (
              <StanceChip stance={fill.side} />
            ) : (
              <span className="text-xs text-faint">No fill</span>
            )
          }
        >
          {fill ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <Stat label="Qty" value={num(fill.qty, 0)} />
              <Stat label="Price" value={money(fill.price)} />
              <Stat label="Slippage" value={`${num(fill.slippage, 2)}`} />
              <Stat label="Commission" value={money(fill.commission)} />
            </dl>
          ) : (
            <p className="text-sm text-faint">
              {verdict.kind === "vetoed"
                ? "Blocked by the risk gate; no order sent."
                : aggregated.side === "hold"
                  ? "Decision was to hold; no order sent."
                  : "No order filled."}
            </p>
          )}
        </RailStage>
      </div>

      <Footer entry={entry} />
    </div>
  );
}

function Header({ entry }: { entry: LedgerEntry }) {
  const { fill, aggregated } = entry;
  const verdict = riskVerdict(entry);
  const outcome = fill
    ? `${STANCE[fill.side].label} ${num(fill.qty, 0)} @ ${num(fill.price, 2)}`
    : verdict.kind === "vetoed"
      ? "No fill · vetoed"
      : aggregated.side === "hold"
        ? "No trade · held"
        : "No fill";
  return (
    <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div className="flex items-baseline gap-2.5">
        <span className="font-mono text-md font-semibold text-fg">
          {entry.symbol}
        </span>
        <span className="font-mono text-xs text-faint tnum">{entry.sim_date}</span>
      </div>
      <span
        className={`font-mono text-xs tnum ${fill ? STANCE[fill.side].text : "text-faint"}`}
      >
        {outcome}
      </span>
    </header>
  );
}

function Footer({ entry }: { entry: LedgerEntry }) {
  return (
    <footer className="flex items-center gap-5 border-t border-line px-5 py-3 font-mono text-2xs text-faint tnum">
      <span>cash {money(entry.portfolio.cash, { compact: true })}</span>
      <span>equity {money(entry.portfolio.equity, { compact: true })}</span>
    </footer>
  );
}

function AdvisorCard({ opinion }: { opinion: AgentOpinion }) {
  const m = STANCE[opinion.stance];
  return (
    <div className="flex min-w-[150px] flex-1 flex-col gap-2 rounded border border-line bg-bg p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-fg">
          {AGENT_LABEL[opinion.agent] ?? opinion.agent}
        </span>
        <StanceChip stance={opinion.stance} />
      </div>
      <ConfidenceBar value={opinion.confidence} stance={opinion.stance} />
      <p className="text-xs leading-relaxed text-muted">{opinion.rationale}</p>
      <span className="mt-auto truncate font-mono text-[10px] text-faint" title={opinion.inputs_hash}>
        {opinion.inputs_hash}
      </span>
      <span className="sr-only">
        {AGENT_LABEL[opinion.agent]} says {m.label} with{" "}
        {Math.round(opinion.confidence * 100)} percent confidence.
      </span>
    </div>
  );
}

/** Consensus bar: proportion of advisor stances, making agreement legible. */
function Tally({ opinions }: { opinions: AgentOpinion[] }) {
  const counts = { buy: 0, hold: 0, sell: 0 };
  for (const o of opinions) counts[o.stance] += 1;
  const total = opinions.length || 1;
  const order: ("buy" | "hold" | "sell")[] = ["buy", "hold", "sell"];
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-1.5 w-20 overflow-hidden rounded-full bg-line">
        {order.map((s) =>
          counts[s] > 0 ? (
            <span
              key={s}
              className={STANCE[s].bar}
              style={{ width: `${(counts[s] / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <span className="font-mono text-2xs text-faint tnum">
        {order
          .filter((s) => counts[s] > 0)
          .map((s) => `${counts[s]}${s[0].toUpperCase()}`)
          .join(" ")}
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-2xs uppercase tracking-wide text-faint">{label}</dt>
      <dd className="font-mono text-sm text-fg tnum">{value}</dd>
    </div>
  );
}
