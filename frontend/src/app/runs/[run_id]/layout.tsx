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
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[0.08em] text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        Runs
      </Link>

      {error && (
        <p className="mt-4 border border-sell/30 bg-sell/5 px-4 py-3 text-sm text-sell">
          {error}
        </p>
      )}

      <header className="mt-4">
        <h1 className="text-2xl font-bold tracking-tight text-fg">
          {run ? run.name : <span className="text-faint">Loading run…</span>}
        </h1>
        {run && (
          <p className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-2xs text-muted tnum">
            <StatusBadge status={run.status} />
            <span className="text-faint">{run.id}</span>
          </p>
        )}
      </header>

      <nav className="mt-6 flex gap-6 border-b border-line">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={[
                "-mb-px border-b-2 pb-2.5 font-mono text-xs uppercase tracking-[0.08em] transition-colors",
                "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent",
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
