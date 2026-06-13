"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { USE_MOCKS } from "@/lib/api";
import { ThemeToggle } from "./ThemeToggle";

type NavItem = {
  href: string;
  label: string;
  match: (path: string) => boolean;
};

const NAV: NavItem[] = [
  {
    href: "/",
    label: "Runs",
    match: (p) => p === "/" || (p.startsWith("/runs/") && p !== "/runs/new"),
  },
  {
    href: "/runs/new",
    label: "New run",
    match: (p) => p === "/runs/new",
  },
];

/**
 * Newspaper masthead: marigold folio bar, the nameplate in serif, section
 * nav, then the classic double rule. The chrome announces the metaphor;
 * the pages carry it.
 */
export function Masthead() {
  const pathname = usePathname();

  return (
    <header>
      <div className="h-1.5 bg-signal" aria-hidden="true" />
      <div className="mx-auto flex max-w-6xl items-baseline justify-between gap-4 px-5 pb-3 pt-4 md:px-8">
        <Link
          href="/"
          className="flex items-baseline gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ClawMark />
          <span className="font-serif text-xl font-bold tracking-tight text-fg">
            Paperclaw
          </span>
          <span className="hidden font-serif text-sm italic text-muted sm:inline">
            The decision ledger
          </span>
        </Link>

        <div className="flex items-center gap-4 md:gap-6">
          <nav className="flex items-baseline gap-4 md:gap-6">
            {NAV.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "whitespace-nowrap border-b-2 pb-0.5 text-sm font-semibold uppercase tracking-[0.06em] transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active
                      ? "border-fg text-fg"
                      : "border-transparent text-muted hover:border-line-strong hover:text-fg",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <DataModeBadge />
          <ThemeToggle />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="rule-double" aria-hidden="true" />
      </div>
    </header>
  );
}

/** The claw: three downstrokes raking through a price line. */
function ClawMark() {
  return (
    <span className="grid h-7 w-7 shrink-0 translate-y-1 place-items-center bg-fg text-bg">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 4c1 6 2 11 2 16M12 4c0 6 0 11 0 16M19 4c-1 6-2 11-2 16"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="square"
        />
      </svg>
    </span>
  );
}

function DataModeBadge() {
  const live = !USE_MOCKS;
  return (
    <span
      title={live ? "Live API" : "Mock data"}
      className="hidden items-center gap-1.5 font-mono text-2xs uppercase tracking-[0.08em] text-muted sm:inline-flex"
    >
      <span
        className={["h-1.5 w-1.5", live ? "bg-buy" : "bg-signal"].join(" ")}
        aria-hidden="true"
      />
      {live ? "Live" : "Mock"}
    </span>
  );
}
