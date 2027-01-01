"use client";

import { useRef, useState } from "react";

import { formatPercent } from "@/lib/format";

const W = 320;
const H = 116;
const PAD = 8;
const MARKET = "var(--color-muted)";
const MINE = "var(--color-brand)";

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPercent(Math.abs(v))}`;

// Two lines from a common start: the reader's holdings and the index. A finger or the mouse on the
// chart reads off any day; the legend then shows that day's values instead of the last ones.
export default function VersusChart({ days, mine, market, labels }: {
  days: string[];
  mine: number[];
  market: number[];
  /** `range` and `until` name what the legend's numbers cover */
  labels: { mine: string; market: string; range: string; until: string };
}) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const n = mine.length;
  const all = [...mine, ...market, 0];
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 0.01;
  const x = (i: number) => PAD + (i / (n - 1)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - PAD * 2);
  const line = (v: number[]) => v.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const i = at ?? n - 1;
  const md = (d: string) => d.slice(5).replace("-", "/");

  const read = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    setAt(Math.max(0, Math.min(n - 1, Math.round(((px - PAD) / (W - PAD * 2)) * (n - 1)))));
  };
  const key = (name: string, v: number, color: string, dash?: string) => (
    <span className="flex items-center gap-1.5">
      <svg width="16" height="4" aria-hidden="true"><line x1="0" y1="2" x2="16" y2="2" stroke={color} strokeWidth="2.5" strokeDasharray={dash} /></svg>
      <span className="text-ink-soft">{name}</span>
      <span className="font-semibold tabular-nums text-ink">{signed(v)}</span>
    </span>
  );
  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
        <span className="tabular-nums text-muted">{at === null ? labels.range : labels.until.replace("{date}", md(days[i]))}</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {key(labels.mine, mine[i], MINE)}
          {key(labels.market, market[i], MARKET, "4 3")}
        </span>
      </figcaption>
      <div
        ref={box}
        className="touch-pan-y"
        onPointerDown={read}
        onPointerMove={read}
        onPointerLeave={() => setAt(null)}
        onPointerUp={(e) => e.pointerType !== "mouse" && setAt(null)}
        onPointerCancel={() => setAt(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="img" aria-label={`${labels.range}：${labels.mine} ${signed(mine[n - 1])}，${labels.market} ${signed(market[n - 1])}`}>
          <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} stroke="var(--color-rule)" />
          {at !== null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--color-bar)" />}
          <path d={line(market)} fill="none" stroke={MARKET} strokeWidth="1.75" strokeDasharray="4 3" strokeLinejoin="round" />
          <path d={line(mine)} fill="none" stroke={MINE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(i)} cy={y(market[i])} r="3.5" fill={MARKET} stroke="var(--color-surface)" strokeWidth="2" />
          <circle cx={x(i)} cy={y(mine[i])} r="4.5" fill={MINE} stroke="var(--color-surface)" strokeWidth="2" />
        </svg>
      </div>
      <div className="flex justify-between text-[11px] tabular-nums text-muted" aria-hidden="true">
        <span>{md(days[0])}</span>
        <span>{md(days[n - 1])}</span>
      </div>
    </figure>
  );
}
