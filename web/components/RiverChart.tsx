"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatNumber, formatPrice } from "@/lib/format";
import { THEME } from "@/lib/theme";
import type { SeriesPoint } from "@/lib/types";

export interface RiverLabels {
  price: string;
  inner: string;
  outer: string;
  median: string;
}

interface Row {
  date: string;
  price: number;
  outer: [number, number] | null;
  inner: [number, number] | null;
  median: number | null;
}

function toRows(series: SeriesPoint[]): Row[] {
  return series.map(({ date, price, bands }) => {
    const [p10, p25, p50, p75, p90] = bands;
    const complete = bands.every((b) => b !== null);
    return {
      date,
      price,
      outer: complete ? [p10 as number, p90 as number] : null,
      inner: complete ? [p25 as number, p75 as number] : null,
      median: p50,
    };
  });
}

// Muted blue-grey bands, ink price line: reads as data, not decoration.
const COLORS = {
  outer: THEME.brandFaint,
  inner: THEME.brandSoft,
  median: THEME.brand,
  price: THEME.ink,
  grid: THEME.grid,
  axis: THEME.muted,
};

export default function RiverChart({
  series,
  labels,
}: {
  series: SeriesPoint[];
  labels: RiverLabels;
}) {
  const rows = toRows(series);
  const axisTick = { fontSize: 11, fill: COLORS.axis };
  return (
    <div>
      <div className="h-64 w-full sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rows}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          >
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => d.slice(0, 4)}
              interval="preserveStartEnd"
              minTickGap={48}
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: COLORS.grid }}
            />
            <YAxis
              orientation="right"
              width={48}
              tickFormatter={(v: number) => formatNumber(v, 0)}
              tick={axisTick}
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
              formatter={(value: number | [number, number], name: string) =>
                Array.isArray(value)
                  ? [
                      `${formatPrice(value[0])} – ${formatPrice(value[1])}`,
                      name,
                    ]
                  : [formatPrice(value), name]
              }
            />
            <Area
              dataKey="outer"
              name={labels.outer}
              stroke="none"
              fill={COLORS.outer}
              fillOpacity={1}
              isAnimationActive={false}
            />
            <Area
              dataKey="inner"
              name={labels.inner}
              stroke="none"
              fill={COLORS.inner}
              fillOpacity={1}
              isAnimationActive={false}
            />
            <Line
              dataKey="median"
              name={labels.median}
              stroke={COLORS.median}
              strokeDasharray="4 3"
              dot={false}
              strokeWidth={1}
              isAnimationActive={false}
            />
            <Line
              dataKey="price"
              name={labels.price}
              stroke={COLORS.price}
              dot={false}
              strokeWidth={1.5}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <LegendItem
          swatch={<span className="block h-[1.5px] w-4 bg-ink" />}
          text={labels.price}
        />
        <LegendItem
          swatch={
            <span
              className="block w-4 border-t border-dashed"
              style={{ borderColor: COLORS.median }}
            />
          }
          text={labels.median}
        />
        <LegendItem
          swatch={
            <span
              className="block h-2.5 w-4"
              style={{ background: COLORS.inner }}
            />
          }
          text={labels.inner}
        />
        <LegendItem
          swatch={
            <span
              className="block h-2.5 w-4"
              style={{ background: COLORS.outer }}
            />
          }
          text={labels.outer}
        />
      </ul>
    </div>
  );
}

function LegendItem({
  swatch,
  text,
}: {
  swatch: React.ReactNode;
  text: string;
}) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true">{swatch}</span>
      {text}
    </li>
  );
}
