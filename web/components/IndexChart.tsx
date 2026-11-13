"use client";

import { useState } from "react";
import {
  CartesianGrid,
  ReferenceDot,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatNumber, formatOneDecimal } from "@/lib/format";
import { THEME } from "@/lib/theme";

const COLORS = { line: THEME.brand, grid: THEME.grid, axis: THEME.muted };

export default function IndexChart({
  series,
  label,
  marker,
}: {
  series: { date: string; close: number }[];
  label: string;
  /** the latest point drawn as a larger dot; tapping it shows `text` (e.g. 歷史偏高) */
  marker?: { text: string; aria: string };
}) {
  const tick = { fontSize: 11, fill: COLORS.axis };
  const [shown, setShown] = useState(false);
  const last = series[series.length - 1];
  // a narrow range (e.g. P/B 2–5) needs a decimal, or ticks round to the same number
  const values = series.map((p) => p.close);
  const digits = Math.max(...values) - Math.min(...values) < 20 ? 1 : 0;
  return (
    <div className="h-56 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={series}
          margin={{ top: marker ? 18 : 8, right: marker ? 12 : 0, bottom: 0, left: 0 }}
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
            tickFormatter={(v: number) => (digits ? formatOneDecimal(v) : formatNumber(v, 0))}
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
          {marker && last && (
            <ReferenceDot
              x={last.date}
              y={last.close}
              ifOverflow="visible"
              shape={(p: { cx?: number; cy?: number }) => {
                const cx = p.cx ?? 0;
                const cy = p.cy ?? 0;
                const w = marker.text.length * 13 + 16;
                return (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={marker.aria}
                    aria-pressed={shown}
                    onClick={() => setShown((v) => !v)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setShown((v) => !v);
                    }}
                    style={{ cursor: "pointer", outline: "none" }}
                  >
                    {/* a larger invisible target for fingers */}
                    <circle cx={cx} cy={cy} r={16} fill="transparent" />
                    <circle cx={cx} cy={cy} r={11} fill={COLORS.line} opacity={0.18} />
                    <circle cx={cx} cy={cy} r={6} fill={COLORS.line} stroke="var(--color-surface)" strokeWidth={2} />
                    {shown && (
                      <g>
                        <rect
                          x={cx - w - 14}
                          y={cy - 14}
                          width={w}
                          height={28}
                          rx={14}
                          fill="var(--color-surface)"
                          stroke={COLORS.line}
                        />
                        <text
                          x={cx - w / 2 - 14}
                          y={cy + 5}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={600}
                          fill="var(--color-ink)"
                        >
                          {marker.text}
                        </text>
                      </g>
                    )}
                  </g>
                );
              }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
