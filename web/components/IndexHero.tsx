"use client";

import { useRef, useState } from "react";

import SlideThumb from "@/components/SlideThumb";
import { formatNumber, formatPercent } from "@/lib/format";
import { RANGES, changeTo, linePaths, rangePoints, type ClosePoint, type RangeKey } from "@/lib/indexRanges";

const W = 1000;
const H = 400;
const tone = (v: number | null) =>
  !v ? "text-price-flat" : v > 0 ? "text-price-up" : "text-price-down";
const arrow = (v: number) => (v > 0 ? "▲" : v < 0 ? "▼" : "—");
const slash = (iso: string) => iso.replaceAll("-", "/");

// Top of the market page: the index close in large type over its own chart, set straight on the page.
// Holding a finger (or the pointer) on the chart shows that day's close in place of the latest one.
export default function IndexHero({
  name,
  close,
  change,
  pct,
  date,
  daily,
  weekly,
  text,
  stats,
  link,
  aside,
}: {
  name: string;
  close: number;
  change: number | null;
  pct: number | null;
  date: string;
  daily: ClosePoint[];
  weekly: ClosePoint[];
  /** ranges: button labels; since: the same periods as "近 3 個月" */
  text: { ranges: Record<RangeKey, string>; since: Record<RangeKey, string>; aria: string; close: string; pick: string };
  /** numbers beside the change of the chosen period */
  stats: { label: string; value: string; tone?: string }[];
  link: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const [range, setRange] = useState<RangeKey>(daily.length > 60 ? "3m" : "5y");
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const points = rangePoints(range, daily, weekly);
  const last = points.length - 1;
  const total = changeTo(points, last);
  const { line, area, y } = linePaths(points, W, H, 24);
  const i = at === null ? last : Math.min(at, last);
  const held = at !== null;
  const heldChange = held ? changeTo(points, i) : null;

  const track = (x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setAt(Math.round(Math.min(Math.max((x - r.left) / r.width, 0), 1) * last));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[15px] font-semibold text-ink">{name}</h1>
        {aside}
      </div>
      <p className="font-display text-[44px] font-semibold leading-[1.1] tabular-nums text-ink">
        {formatNumber(points.length && held ? points[i][1] : close)}
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3 text-[15px] tabular-nums">
        {held ? (
          <span className="font-semibold text-ink">{slash(points[i][0])}</span>
        ) : (
          change !== null && (
            <span className={`font-semibold ${tone(change)}`}>
              <span aria-hidden="true">{arrow(change)} </span>
              {formatNumber(Math.abs(change))}（{formatPercent(Math.abs(pct ?? 0))}）
            </span>
          )
        )}
        {held && heldChange !== null ? (
          <span className={tone(heldChange)}>
            {arrow(heldChange)} {formatPercent(Math.abs(heldChange))}
          </span>
        ) : (
          <span className="text-[13px] text-muted">{text.close.replace("{date}", slash(date).slice(5))}</span>
        )}
        <span className="ml-auto">{link}</span>
      </p>

      {points.length > 1 && (
        <>
          <div
            ref={box}
            role="img"
            aria-label={text.aria.replace("{range}", text.since[range]).replace("{change}", total === null ? "—" : `${total > 0 ? "+" : ""}${formatPercent(total)}`)}
            className={`index-hero-chart relative -mx-4 mt-3 h-44 cursor-crosshair touch-pan-y select-none sm:mx-0 sm:h-60 ${tone(total)}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              track(e.clientX);
            }}
            onPointerMove={(e) => (e.pointerType === "mouse" || held) && track(e.clientX)}
            onPointerUp={(e) => e.pointerType !== "mouse" && setAt(null)}
            onPointerCancel={() => setAt(null)}
            onPointerLeave={() => setAt(null)}
          >
            <svg key={range} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="chart-wipe absolute inset-0 size-full">
              <path d={area} fill="currentColor" opacity={0.09} />
              <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {held && (
              <>
                <span aria-hidden="true" className="absolute inset-y-0 w-px bg-ink/25" style={{ left: `${(i / last) * 100}%` }} />
                <span
                  aria-hidden="true"
                  className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-current"
                  style={{ left: `${(i / last) * 100}%`, top: `${(y(points[i][1]) / H) * 100}%` }}
                />
              </>
            )}
          </div>
          <div role="group" aria-label={text.pick} className="relative mt-2 flex">
            <SlideThumb active={RANGES.findIndex((r) => r.key === range)} className="rounded-full bg-ink/[0.07] dark:bg-white/[0.14]" />
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                data-seg
                aria-pressed={r.key === range}
                onClick={() => {
                  setRange(r.key);
                  setAt(null);
                }}
                className={`relative z-[1] min-h-9 flex-1 rounded-full text-[13px] font-semibold ${r.key === range ? "text-ink" : "text-muted hover:text-ink"}`}
              >
                {text.ranges[r.key]}
              </button>
            ))}
          </div>
        </>
      )}
      <dl className="mt-3 flex divide-x divide-rule">
        {[
          ...(total === null
            ? []
            : [{ label: text.since[range], value: `${total > 0 ? "+" : ""}${formatPercent(total)}`, tone: tone(total) }]),
          ...stats,
        ].map((x, k) => (
          <div key={k} className="min-w-0 flex-1 px-2.5 first:pl-0 last:pr-0">
            <dt className="truncate text-xs text-muted">{x.label}</dt>
            <dd className={`truncate text-[15px] font-semibold tracking-tight tabular-nums sm:text-[17px] ${x.tone ?? "text-ink"}`}>{x.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
