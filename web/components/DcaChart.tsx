"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatNumber } from "@/lib/format";
import { THEME } from "@/lib/theme";

export interface ChartLine {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
}

const GRID = THEME.grid;
const AXIS = THEME.muted;

// Several value lines over time (backtest) or years (projection).
export default function DcaChart({
  data,
  lines,
  xKey,
  xFormat,
}: {
  data: Record<string, number | string>[];
  lines: ChartLine[];
  xKey: string;
  xFormat: (v: string | number) => string;
}) {
  const tick = { fontSize: 11, fill: AXIS };
  return (
    <div className="h-60 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis
            dataKey={xKey}
            tickFormatter={xFormat}
            interval="preserveStartEnd"
            minTickGap={40}
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: GRID }}
          />
          <YAxis
            orientation="right"
            width={64}
            tickFormatter={(v: number) => formatNumber(v, 0)}
            tick={tick}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              border: `1px solid ${GRID}`,
              borderRadius: 2,
              fontSize: 12,
              boxShadow: "none",
            }}
            labelFormatter={(v) => xFormat(v as string | number)}
            formatter={(v: number, name: string) => [formatNumber(v, 0), name]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="plainline" />
          {lines.map((l) => (
            <Line
              key={l.key}
              dataKey={l.key}
              name={l.label}
              stroke={l.color}
              strokeDasharray={l.dashed ? "4 3" : undefined}
              dot={false}
              strokeWidth={1.5}
              isAnimationActive={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
