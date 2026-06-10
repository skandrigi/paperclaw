"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { USE_MOCKS } from "@/lib/api";
import { ThemeToggle } from "./ThemeToggle";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  match: (path: string) => boolean;
};

const NAV: NavItem[] = [
  {
    href: "/",
    label: "Runs",
    icon: <RunsIcon />,
    match: (p) => p === "/" || (p.startsWith("/runs/") && p !== "/runs/new"),
  },
  {
    href: "/runs/new",
    label: "New run",
    icon: <PlusIcon />,
    match: (p) => p === "/runs/new",
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 flex h-screen w-[60px] shrink-0 flex-col border-r border-line bg-bg md:w-[224px]">
      <div className="flex h-14 items-center justify-center border-b border-line px-3 md:justify-start md:px-5">
        <Wordmark />
      </div>

      <nav className="flex flex-col pt-3">
        {NAV.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={active ? "page" : undefined}
              className={[
                "group relative flex items-center justify-center gap-2.5 px-3 py-2.5 font-mono text-xs uppercase tracking-[0.08em] transition-colors md:justify-start md:px-5",
                "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent",
                active
                  ? "bg-surface text-fg"
                  : "text-muted hover:bg-surface/60 hover:text-fg",
              ].join(" ")}
            >
              <span
                className={[
                  "absolute bottom-0 left-0 top-0 w-[2px] bg-accent transition-opacity",
                  active ? "opacity-100" : "opacity-0",
                ].join(" ")}
                aria-hidden="true"
              />
              <span
                className={
                  active ? "text-accent" : "text-faint group-hover:text-muted"
                }
              >
                {item.icon}
              </span>
              <span className="hidden md:inline">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col items-center gap-3 border-t border-line px-2 py-3 md:flex-row md:justify-between md:px-4">
        <DataModeBadge />
        <ThemeToggle />
      </div>
    </aside>
  );
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 text-base font-bold tracking-tight text-fg">
      <span className="grid h-6 w-6 shrink-0 place-items-center border border-accent/50 text-accent">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 15l4-5 3.5 3L17 7l3 3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        </svg>
      </span>
      <span className="hidden md:inline">Paperclaw</span>
    </span>
  );
}

function DataModeBadge() {
  const live = !USE_MOCKS;
  return (
    <span
      title={live ? "Live API" : "Mock data"}
      className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[0.08em] text-muted"
    >
      <span
        className={["h-1.5 w-1.5", live ? "bg-buy" : "bg-accent"].join(" ")}
        aria-hidden="true"
      />
      <span className="hidden md:inline">{live ? "Live API" : "Mock data"}</span>
    </span>
  );
}

function RunsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
