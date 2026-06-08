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
    <aside className="sticky top-0 flex h-screen w-[224px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex h-14 items-center gap-2 px-5">
        <Wordmark />
      </div>

      <nav className="flex flex-col gap-0.5 px-3 pt-2">
        {NAV.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={[
                "group relative flex items-center gap-2.5 rounded px-3 py-1.5 text-sm transition-colors",
                active
                  ? "bg-raised text-fg"
                  : "text-muted hover:bg-raised/60 hover:text-fg",
              ].join(" ")}
            >
              <span
                className={[
                  "absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent transition-opacity",
                  active ? "opacity-100" : "opacity-0",
                ].join(" ")}
              />
              <span className={active ? "text-accent" : "text-faint group-hover:text-muted"}>
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center justify-between border-t border-line px-4 py-3">
        <DataModeBadge />
        <ThemeToggle />
      </div>
    </aside>
  );
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-sm font-semibold tracking-tight text-fg">
      <span className="grid h-6 w-6 place-items-center rounded bg-accent/15 text-accent">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 15l4-5 3.5 3L17 7l3 3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      Paperclaw
    </span>
  );
}

function DataModeBadge() {
  const live = !USE_MOCKS;
  return (
    <span className="inline-flex items-center gap-1.5 text-2xs uppercase tracking-wide text-faint">
      <span
        className={[
          "h-1.5 w-1.5 rounded-full",
          live ? "bg-buy" : "bg-accent",
        ].join(" ")}
      />
      {live ? "Live API" : "Mock data"}
    </span>
  );
}

function RunsIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
