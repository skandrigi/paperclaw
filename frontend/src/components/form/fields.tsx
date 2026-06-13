"use client";

import type { ReactNode } from "react";

const inputBase =
  "w-full border border-line-strong bg-raised px-3 py-2 text-sm text-fg placeholder:text-faint transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-2xs font-bold uppercase tracking-[0.1em] text-fg"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-sell">{error}</p>
      ) : hint ? (
        <p className="text-xs text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({
  id,
  value,
  onChange,
  placeholder,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      className={`${inputBase} ${invalid ? "border-sell" : ""}`}
    />
  );
}

export function DateInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}) {
  return (
    <input
      id={id}
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
      className={`${inputBase} font-mono ${invalid ? "border-sell" : ""}`}
    />
  );
}

/** Numeric input that propagates a parsed number (NaN when blank). */
export function NumberInput({
  id,
  value,
  onChange,
  step,
  min,
  max,
  prefix,
  invalid,
}: {
  id?: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  prefix?: string;
  invalid?: boolean;
}) {
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-faint">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={Number.isFinite(value) ? value : ""}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        aria-invalid={invalid || undefined}
        className={`${inputBase} font-mono ${prefix ? "pl-7" : ""} ${invalid ? "border-sell" : ""}`}
      />
    </div>
  );
}

export function Select<T extends string>({
  id,
  value,
  onChange,
  options,
}: {
  id?: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`${inputBase} cursor-pointer appearance-none pr-9`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" strokeLinecap="square" />
      </svg>
    </div>
  );
}

/**
 * Membership toggle for the panel roster: who is seated.
 * Active = a decisive ink block, not a tint.
 */
export function PillToggle({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        active
          ? "border-fg bg-fg text-bg"
          : "border-line-strong bg-raised text-muted hover:border-fg hover:text-fg",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

/** Accessible switch for booleans (long-only). */
export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-sm font-medium text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <span
        className={[
          "relative h-5 w-9 border transition-colors",
          checked ? "border-fg bg-fg" : "border-line-strong bg-raised",
        ].join(" ")}
      >
        <span
          className={[
            "absolute top-1/2 h-3 w-3 -translate-y-1/2 transition-all",
            checked ? "left-[20px] bg-signal" : "left-1 bg-faint",
          ].join(" ")}
        />
      </span>
      {label}
    </button>
  );
}
