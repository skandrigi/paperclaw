"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useRun } from "@/lib/hooks";
import { StatusBadge } from "@/components/ui/StatusBadge";

const BackChevron = () => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="square"
    aria-hidden="true"
  >
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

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

  // The Decisions route is the one-screen instrument: its chrome collapses to
  // a single line and the work area fills the rest of the viewport. Every
  // other route reads as an article, with room to breathe.
  const dense = pathname === `${base}/ledger`;

  const tabNav = (
    <nav className={dense ? "flex gap-5" : "mt-6 flex gap-7 border-b-2 border-fg"}>
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={[
              "border-b-[3px] font-bold uppercase tracking-[0.06em] transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              dense ? "pb-1 text-2xs" : "-mb-0.5 pb-2 text-sm",
              active
                ? "border-signal text-fg"
                : "border-transparent text-muted hover:text-fg",
            ].join(" ")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );

  if (dense) {
    return (
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b-2 border-fg">
          <div className="mx-auto w-full max-w-[1500px] px-5 md:px-8">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
                <Link
                  href="/"
                  className="inline-flex shrink-0 items-center gap-1 text-2xs font-bold uppercase tracking-[0.08em] text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <BackChevron />
                  Runs
                </Link>
                <span className="h-3.5 w-px shrink-0 bg-line-strong" aria-hidden="true" />
                <h1 className="truncate font-serif text-lg font-bold tracking-tight text-fg">
                  {run ? run.name : "Loading run…"}
                </h1>
                {run && <span className="shrink-0">{<StatusBadge status={run.status} />}</span>}
              </div>
              <div className="w-full shrink-0 sm:w-auto">{tabNav}</div>
            </div>
          </div>
        </div>

        {error && (
          <p className="mx-auto mt-3 w-full max-w-[1500px] border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
            {error}
          </p>
        )}

        <div className="mx-auto min-h-0 w-full max-w-[1500px] flex-1 px-5 pt-4 md:px-8">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <BackChevron />
        Runs
      </Link>

      {error && (
        <p className="mt-4 border-2 border-sell bg-sell/5 px-4 py-3 text-sm font-medium text-sell">
          {error}
        </p>
      )}

      {/* Article header: the run is the story. */}
      <header className="mt-4">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-fg md:text-3xl">
          {run ? run.name : <span className="text-faint">Loading run…</span>}
        </h1>
        {run && (
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            <StatusBadge status={run.status} />
            <span className="font-mono text-2xs text-faint tnum">{run.id}</span>
          </p>
        )}
      </header>

      {tabNav}

      <div className="pt-7">{children}</div>
    </div>
  );
}
