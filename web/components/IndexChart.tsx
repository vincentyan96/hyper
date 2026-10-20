"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatNumber } from "@/lib/format";
import { THEME } from "@/lib/theme";

const COLORS = { line: THEME.brand, grid: THEME.grid, axis: THEME.muted };

export default function IndexChart({
  series,
  label,
}: {
  series: { date: string; close: number }[];
  label: string;
}) {
  const tick = { fontSize: 11, fill: COLORS.axis };
  return (
    <div className="h-56 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={series}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke={COLORS.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => d.slice(0, 4)}
            interval="preserveStartEnd"
            minTickGap={48}
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: COLORS.grid }}
          />
          <YAxis
            orientation="right"
            width={52}
            tickFormatter={(v: number) => formatNumber(v, 0)}
            tick={tick}
            tickLine={false}
            axisLine={false}
            domain={["auto", "auto"]}
          />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              border: `1px solid ${COLORS.grid}`,
              borderRadius: 2,
              fontSize: 12,
              boxShadow: "none",
            }}
            formatter={(v: number) => [formatNumber(v), label]}
          />
          <Line
            dataKey="close"
            stroke={COLORS.line}
            dot={false}
            strokeWidth={1.5}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
