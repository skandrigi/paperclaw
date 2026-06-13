import { Masthead } from "./Masthead";

/**
 * App frame: masthead over a single content column, like a broadsheet page.
 * The shell is pinned to the viewport so the masthead stays put and each
 * page owns the height below it; long pages scroll inside the main column,
 * the decision inspector fills it exactly. A faint paper grain sits under
 * everything as the stock the edition is printed on.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <div className="paper-grain" aria-hidden="true" />
      <Masthead />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
