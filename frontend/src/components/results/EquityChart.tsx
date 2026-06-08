"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { components } from "@/lib/api/types";
import { longDate, money, shortMonth } from "@/lib/format";

type EquityPoint = components["schemas"]["EquityPoint"];

/** Read a design token (RGB channels) and keep it current across theme toggles. */
function useToken(name: string): string {
  const [val, setVal] = useState("0 0 0");
  useEffect(() => {
    const read = () =>
      setVal(
        getComputedStyle(document.documentElement)
          .getPropertyValue(name)
          .trim() || "0 0 0",
      );
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, [name]);
  return val;
}

export function EquityChart({ data }: { data: EquityPoint[] }) {
  const accent = `rgb(${useToken("--accent")})`;
  const line = `rgb(${useToken("--line")})`;
  const faint = `rgb(${useToken("--faint")})`;

  const baseline = data[0]?.equity;
  const first = data[0];
  const last = data[data.length - 1];
  const summary =
    first && last
      ? `Equity curve from ${money(first.equity)} on ${longDate(first.date)} to ${money(last.equity)} on ${longDate(last.date)}.`
      : "Equity curve.";

  return (
    <div className="h-[320px] w-full" role="img" aria-label={summary}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 18, bottom: 0, left: 8 }}>
          <defs>
            <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={0.16} />
              <stop offset="100%" stopColor={accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={line} vertical={false} />
          {baseline !== undefined && (
            <ReferenceLine
              y={baseline}
              stroke={faint}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}
          <XAxis
            dataKey="date"
            tickFormatter={shortMonth}
            tick={{ fill: faint, fontSize: 11, fontFamily: "var(--font-mono)" }}
            tickLine={false}
            axisLine={{ stroke: line }}
            minTickGap={48}
            interval="preserveStartEnd"
            padding={{ right: 12 }}
          />
          <YAxis
            tickFormatter={(v: number) => money(v, { compact: true })}
            tick={{ fill: faint, fontSize: 11, fontFamily: "var(--font-mono)" }}
            tickLine={false}
            axisLine={false}
            width={56}
            domain={["auto", "auto"]}
          />
          <Tooltip
            cursor={{ stroke: faint, strokeWidth: 1 }}
            content={<EquityTooltip />}
          />
          <Area
            type="monotone"
            dataKey="equity"
            stroke={accent}
            strokeWidth={1.75}
            fill="url(#equityFill)"
            dot={false}
            activeDot={{ r: 3, fill: accent, stroke: "none" }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function EquityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
}) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded border border-line-strong bg-surface px-3 py-2 shadow-lg">
      <div className="font-mono text-2xs text-faint">{longDate(label)}</div>
      <div className="mt-0.5 font-mono text-sm text-fg tnum">
        {money(payload[0].value)}
      </div>
    </div>
  );
}
