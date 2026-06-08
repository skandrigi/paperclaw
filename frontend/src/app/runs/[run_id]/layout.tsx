"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useRun } from "@/lib/hooks";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function RunLayout({ children }: { children: React.ReactNode }) {
  const { run_id } = useParams<{ run_id: string }>();
  const pathname = usePathname();
  const { run, error } = useRun(run_id);

  const base = `/runs/${run_id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/results`, label: "Results" },
    { href: `${base}/ledger`, label: "Decisions" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        Runs
      </Link>

      {error && (
        <p className="mt-4 rounded border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
          {error}
        </p>
      )}

      <header className="mt-2 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-fg">
            {run ? run.name : <span className="text-faint">Loading run…</span>}
          </h1>
          {run && <p className="mt-1 font-mono text-2xs text-faint">{run.id}</p>}
        </div>
        {run && <StatusBadge status={run.status} />}
      </header>

      <nav className="mt-5 flex gap-1 border-b border-line">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={[
                "relative -mb-px border-b-2 px-3 py-2 text-sm transition-colors",
                active
                  ? "border-accent text-fg"
                  : "border-transparent text-muted hover:text-fg",
              ].join(" ")}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div className="pt-7">{children}</div>
    </div>
  );
}
