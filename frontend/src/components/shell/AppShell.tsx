import { Sidebar } from "./Sidebar";

/**
 * App frame: persistent sidebar + scrollable content column. Deliberately
 * minimal chrome — the data and the decision chain are the focus.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
