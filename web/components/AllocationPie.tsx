"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { formatNumber, formatPercent } from "@/lib/format";

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

// Donut: part-to-whole of the portfolio. Identity is never color alone: the
// legend table next to it (PortfolioView) lists every slice with name and share.
export default function AllocationPie({
  slices,
  total,
  centerLabel,
}: {
  slices: Slice[];
  total: number;
  centerLabel: string;
}) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[15rem]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="label"
            innerRadius="62%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            stroke="var(--color-surface)"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {slices.map((s) => (
              <Cell key={s.key} fill={s.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              border: "1px solid var(--color-rule)",
              borderRadius: 2,
              fontSize: 12,
              boxShadow: "none",
            }}
            formatter={(value: number, name: string) => [
              `${formatNumber(value, 0)}（${formatPercent(value / total)}）`,
              name,
            ]}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs text-muted">{centerLabel}</span>
        <span className="text-lg font-semibold tabular-nums text-ink">
          {formatNumber(total, 0)}
        </span>
      </div>
    </div>
  );
}
