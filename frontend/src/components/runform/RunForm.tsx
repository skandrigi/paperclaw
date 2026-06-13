"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, type GeneratedStrategy, type StrategyInfo } from "@/lib/api";
import {
  ADVISORS,
  ADVISOR_LABELS,
  AGGREGATORS,
  defaultForm,
  defaultParams,
  paramFields,
  validate,
  NL_STRATEGY_TYPE,
  type AdvisorId,
  type RunForm as RunFormState,
  type StrategyType,
} from "@/lib/runConfig";
import {
  DateInput,
  Field,
  NumberInput,
  PillToggle,
  Select,
  Switch,
  TextInput,
} from "@/components/form/fields";
import { SymbolsInput } from "@/components/form/SymbolsInput";
import { NlStrategyBuilder } from "@/components/runform/NlStrategyBuilder";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RunForm({ strategies }: { strategies: StrategyInfo[] }) {
  const router = useRouter();

  const [form, setForm] = useState<RunFormState>(() => {
    const base = defaultForm();
    const info = strategies.find((s) => s.type === base.strategyType);
    return { ...base, params: defaultParams(info) };
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { errors, value } = validate(form, strategies);
  const show = (key: string) =>
    submitted || touched[key] ? errors[key] : undefined;
  const touch = (key: string) => setTouched((t) => ({ ...t, [key]: true }));

  const set = <K extends keyof RunFormState>(key: K, v: RunFormState[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    touch(key as string);
  };

  function onStrategyChange(type: StrategyType) {
    const info = strategies.find((s) => s.type === type);
    setForm((f) => ({ ...f, strategyType: type, params: defaultParams(info) }));
  }

  function onGenerated(g: GeneratedStrategy | null) {
    setForm((f) => ({ ...f, nlSpec: g?.spec ?? null, nlName: g?.name ?? null }));
    touch("strategy");
  }

  const isNl = form.strategyType === NL_STRATEGY_TYPE;
  const activeStrategy = strategies.find((s) => s.type === form.strategyType);
  const fields = paramFields(activeStrategy);
  const strategyOptions = [
    ...strategies.map((s) => ({ value: s.type as StrategyType, label: s.name })),
    { value: NL_STRATEGY_TYPE, label: "Natural language" },
  ];
  const enabledAdvisors = ADVISORS.filter((a) => form.advisors[a]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const res = validate(form, strategies);
    if (!res.value) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await api.createRun(res.value);
      router.push(`/runs/${created.run_id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-10">
      {/* Basics */}
      <Section title="Basics" desc="Name the run and choose the universe and window.">
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Run name" htmlFor="name" error={show("name")}>
              <TextInput
                id="name"
                value={form.name}
                onChange={(v) => set("name", v)}
                placeholder="MA crossover demo"
                invalid={!!show("name")}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field
              label="Universe"
              error={show("universe")}
              hint="Tickers the backtest may trade. Enter or comma to add."
            >
              <SymbolsInput
                value={form.universe}
                onChange={(v) => set("universe", v)}
                invalid={!!show("universe")}
              />
            </Field>
          </div>
          <Field label="Start date" htmlFor="start" error={show("start_date")}>
            <DateInput
              id="start"
              value={form.start_date}
              onChange={(v) => set("start_date", v)}
              invalid={!!show("start_date")}
            />
          </Field>
          <Field label="End date" htmlFor="end" error={show("end_date")}>
            <DateInput
              id="end"
              value={form.end_date}
              onChange={(v) => set("end_date", v)}
              invalid={!!show("end_date")}
            />
          </Field>
          <Field
            label="Starting capital"
            htmlFor="capital"
            error={show("starting_capital")}
          >
            <NumberInput
              id="capital"
              prefix="$"
              value={Number(form.starting_capital)}
              onChange={(v) =>
                set("starting_capital", Number.isFinite(v) ? String(v) : "")
              }
              step={1000}
              min={0}
              invalid={!!show("starting_capital")}
            />
          </Field>
        </div>
      </Section>

      {/* Strategy */}
      <Section title="Strategy" desc="The signal source the advisors react to.">
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          <Field label="Strategy" htmlFor="strategy">
            <Select<StrategyType>
              id="strategy"
              value={form.strategyType}
              onChange={onStrategyChange}
              options={strategyOptions}
            />
          </Field>
          <div className="hidden sm:block" />
          {isNl ? (
            <>
              <p className="-mt-2 text-sm text-muted sm:col-span-2">
                Describe a strategy in plain English; a local model translates it into a
                declarative spec the engine runs deterministically.
              </p>
              <NlStrategyBuilder
                description={form.nlDescription}
                onDescriptionChange={(v) => set("nlDescription", v)}
                universe={form.universe}
                spec={form.nlSpec}
                name={form.nlName}
                onGenerated={onGenerated}
                invalid={!!show("strategy")}
              />
              {show("strategy") && (
                <p className="-mt-1 text-xs text-sell sm:col-span-2">{show("strategy")}</p>
              )}
            </>
          ) : (
            <>
              {activeStrategy && (
                <p className="-mt-2 text-sm text-muted sm:col-span-2">
                  {activeStrategy.description}
                </p>
              )}
              {fields.length === 0 ? (
                <p className="text-sm text-faint sm:col-span-2">
                  No parameters for this strategy.
                </p>
              ) : (
                fields.map((f) => (
                  <Field
                    key={f.key}
                    label={cap(f.key)}
                    htmlFor={`param-${f.key}`}
                    error={show(`param_${f.key}`)}
                    hint={
                      f.min !== undefined && f.max !== undefined
                        ? `${f.min}–${f.max}`
                        : undefined
                    }
                  >
                    <NumberInput
                      id={`param-${f.key}`}
                      value={form.params[f.key]}
                      onChange={(v) => {
                        setForm((s) => ({ ...s, params: { ...s.params, [f.key]: v } }));
                        touch(`param_${f.key}`);
                      }}
                      step={f.type === "integer" ? 1 : 0.01}
                      min={f.min}
                      max={f.max}
                      invalid={!!show(`param_${f.key}`)}
                    />
                  </Field>
                ))
              )}
            </>
          )}
        </div>
      </Section>

      {/* Advisors + aggregator */}
      <Section
        title="Advisory panel"
        desc="Which agents weigh in, and how their opinions combine."
      >
        <Field label="Advisors enabled" error={show("advisors")}>
          <div className="flex flex-wrap gap-2">
            {ADVISORS.map((a) => (
              <PillToggle
                key={a}
                active={form.advisors[a]}
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    advisors: { ...f.advisors, [a]: !f.advisors[a] },
                  }));
                  touch("advisors");
                }}
              >
                {ADVISOR_LABELS[a]}
              </PillToggle>
            ))}
          </div>
        </Field>

        <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          <Field label="Aggregator" htmlFor="aggregator">
            <Select
              id="aggregator"
              value={form.aggregatorType}
              onChange={(v) => set("aggregatorType", v)}
              options={AGGREGATORS.map((a) => ({ value: a.value, label: a.label }))}
            />
          </Field>
          <p className="text-sm text-muted sm:self-end sm:pb-2.5">
            {AGGREGATORS.find((a) => a.value === form.aggregatorType)?.blurb}
          </p>
        </div>

        {form.aggregatorType === "weighted_vote" && (
          <div className="mt-5">
            <Field
              label="Advisor weights"
              error={show("weights")}
              hint="Relative influence of each enabled advisor."
            >
              {enabledAdvisors.length === 0 ? (
                <p className="text-sm text-faint">Enable an advisor to weight it.</p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {enabledAdvisors.map((a) => (
                    <div key={a} className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted">{ADVISOR_LABELS[a]}</span>
                      <NumberInput
                        value={form.weights[a as AdvisorId]}
                        onChange={(v) => {
                          setForm((f) => ({
                            ...f,
                            weights: { ...f.weights, [a]: v },
                          }));
                          touch("weights");
                        }}
                        step={0.05}
                        min={0}
                        invalid={!!show("weights")}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Field>
          </div>
        )}
      </Section>

      {/* Risk */}
      <Section title="Risk limits" desc="Guardrails the risk manager enforces on every fill.">
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          <Field
            label="Max position"
            htmlFor="maxpos"
            error={show("risk_max_position_pct")}
            hint="Fraction of equity per name (0–1)."
          >
            <NumberInput
              id="maxpos"
              value={form.risk.max_position_pct}
              onChange={(v) => {
                setForm((f) => ({ ...f, risk: { ...f.risk, max_position_pct: v } }));
                touch("risk_max_position_pct");
              }}
              step={0.05}
              min={0}
              max={1}
              invalid={!!show("risk_max_position_pct")}
            />
          </Field>
          <Field
            label="Max drawdown"
            htmlFor="maxdd"
            error={show("risk_max_drawdown_pct")}
            hint="Halt threshold on peak-to-trough loss (0–1)."
          >
            <NumberInput
              id="maxdd"
              value={form.risk.max_drawdown_pct}
              onChange={(v) => {
                setForm((f) => ({ ...f, risk: { ...f.risk, max_drawdown_pct: v } }));
                touch("risk_max_drawdown_pct");
              }}
              step={0.05}
              min={0}
              max={1}
              invalid={!!show("risk_max_drawdown_pct")}
            />
          </Field>
          <div className="pt-1">
            <Switch
              id="longonly"
              checked={form.risk.long_only}
              onChange={(v) =>
                setForm((f) => ({ ...f, risk: { ...f.risk, long_only: v } }))
              }
              label="Long only"
            />
          </div>
        </div>
      </Section>

      {/* Submit bar */}
      <div className="flex flex-col gap-3 border-t-2 border-fg pt-5">
        {submitError && (
          <p className="border-2 border-sell bg-sell/5 px-3 py-2 text-sm font-medium text-sell">
            Couldn’t create run: {submitError}
          </p>
        )}
        {submitted && !value && (
          <p className="text-xs text-faint">
            Fix the highlighted fields to enable submission.
          </p>
        )}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!value || submitting}
            className="inline-flex items-center gap-2 bg-signal px-5 py-2.5 text-sm font-bold uppercase tracking-[0.04em] text-on-signal shadow-tooltip transition-all hover:opacity-90 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {submitting ? "Creating…" : "Create run"}
          </button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

/** Ruled form section: serif title in the margin column, like a spec sheet. */
function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 gap-x-10 gap-y-4 border-t border-line pt-5 lg:grid-cols-[200px_1fr]">
      <div>
        <h2 className="font-serif text-lg font-semibold text-fg">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{desc}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}
