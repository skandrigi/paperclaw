"use client";

import { useEffect, useState } from "react";
import { api, type BacktestResult, type RunDetail } from "@/lib/api";

const POLL_MS = 1500;
const isPending = (s: RunDetail["status"]) => s === "queued" || s === "running";

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Fetch a run; poll its status until it reaches a terminal state. */
export function useRun(runId?: string) {
  const [run, setRun] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      try {
        const r = await api.getRun(runId);
        if (!active) return;
        setRun(r);
        if (isPending(r.status)) timer = setTimeout(tick, POLL_MS);
      } catch (e) {
        if (active) setError(msg(e));
      }
    };
    tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [runId]);

  return { run, error };
}

/** Fetch a run's backtest result; poll while it is still queued/running. */
export function useRunResult(runId?: string) {
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      try {
        const r = await api.getRunResult(runId);
        if (!active) return;
        setResult(r);
        if (isPending(r.status)) timer = setTimeout(tick, POLL_MS);
      } catch (e) {
        if (active) setError(msg(e));
      }
    };
    tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [runId]);

  return { result, error };
}
