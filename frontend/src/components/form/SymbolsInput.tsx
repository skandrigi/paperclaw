"use client";

import { useState } from "react";
import { normalizeSymbol } from "@/lib/runConfig";

/** Chip editor for the universe: type a ticker, Enter/comma to add, × to remove. */
export function SymbolsInput({
  value,
  onChange,
  invalid,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  invalid?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function commit(raw: string) {
    const sym = normalizeSymbol(raw);
    if (sym && !value.includes(sym)) onChange([...value, sym]);
    setDraft("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (draft.trim()) commit(draft);
    } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div
      className={[
        "flex flex-wrap items-center gap-1.5 border bg-raised px-2 py-2 transition-colors focus-within:border-accent focus-within:ring-1 focus-within:ring-accent",
        invalid ? "border-sell" : "border-line-strong",
      ].join(" ")}
    >
      {value.map((sym) => (
        <span
          key={sym}
          className="inline-flex items-center gap-1 border border-line bg-bg px-2 py-1 font-mono text-xs font-medium text-fg"
        >
          {sym}
          <button
            type="button"
            onClick={() => onChange(value.filter((s) => s !== sym))}
            aria-label={`Remove ${sym}`}
            className="text-faint transition-colors hover:text-sell"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft.trim() && commit(draft)}
        placeholder={value.length === 0 ? "Add tickers…" : ""}
        className="min-w-[5rem] flex-1 bg-transparent px-1 py-0.5 font-mono text-sm uppercase text-fg placeholder:font-sans placeholder:normal-case placeholder:text-faint focus:outline-none"
      />
    </div>
  );
}
