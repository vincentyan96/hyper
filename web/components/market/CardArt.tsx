import type { ValuationPosition, Zone } from "@/lib/types";

// The small pictures on the market cards: real numbers, no axes, one line saying what they are.
// The exact figures are in the row below the picture and in the sheet, so each is one image to a
// screen reader.

const W = 320;

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="img" aria-label={label} className="space-y-1.5">
      {children}
      <p aria-hidden="true" className="text-xs text-muted">
        {label}
      </p>
    </div>
  );
}

const tone = (v: number) => (v > 0 ? "var(--color-price-up)" : v < 0 ? "var(--color-price-down)" : "var(--color-price-flat)");

/** Closing line over a fading area, in the colour of the change over the whole span. */
export function Trend({ closes, label }: { closes: number[]; label: string }) {
  if (closes.length < 2) return null;
  const H = 84;
  const [low, high] = [Math.min(...closes), Math.max(...closes)];
  const x = (i: number) => (i / (closes.length - 1)) * (W - 8) + 2;
  const y = (v: number) => 6 + (1 - (v - low) / (high - low || 1)) * (H - 14);
  const line = closes.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const last = closes.length - 1;
  const color = tone(closes[last] - closes[0]);
  return (
    <Frame label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden="true">
        <defs>
          <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.28" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}L${x(last)} ${H}L${x(0)} ${H}Z`} fill="url(#trend-fill)" />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last)} cy={y(closes[last])} r="4" fill={color} />
      </svg>
    </Frame>
  );
}

/** Columns above and below one baseline, red up and green down. */
export function Columns({ values, label }: { values: number[]; label: string }) {
  if (values.length === 0) return null;
  const H = 72;
  const top = Math.max(0, ...values);
  const span = top - Math.min(0, ...values) || 1;
  const zero = (top / span) * (H - 4) + 2;
  const step = W / values.length;
  const w = Math.min(step * 0.68, 20);
  return (
    <Frame label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden="true">
        {values.map((v, i) => {
          const h = Math.max((Math.abs(v) / span) * (H - 4), 1.5);
          return <rect key={i} x={i * step + (step - w) / 2} y={v >= 0 ? zero - h : zero} width={w} height={h} rx={Math.min(w / 2, h / 2, 3)} fill={tone(v)} />;
        })}
        <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--color-rule)" />
      </svg>
    </Frame>
  );
}

/** Where the P/E stands between its five-year low and high; the thicker part is the middle half. */
export function Position({ pe, label, ends }: { pe: ValuationPosition; label: string; ends: [string, string] }) {
  const { low, high, p25, p75, current } = pe;
  if (current === null || low === null || high === null || p25 === null || p75 === null || high <= low) return null;
  const at = (v: number) => Math.min(Math.max((v - low) / (high - low), 0), 1) * 100;
  return (
    <Frame label={label}>
      <div aria-hidden="true" className="relative h-9">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-rule" />
        <span className="absolute top-1/2 h-3.5 -translate-y-1/2 rounded-full bg-brand/35" style={{ left: `${at(p25)}%`, width: `${at(p75) - at(p25)}%` }} />
        <span className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-surface bg-brand" style={{ left: `clamp(12px, ${at(current)}%, calc(100% - 12px))` }} />
      </div>
      <div aria-hidden="true" className="-mt-1 flex justify-between text-xs tabular-nums text-ink-soft">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </Frame>
  );
}

const ZONE: Record<Zone, string> = { low: "var(--color-status-low)", mid: "var(--color-status-mid)", high: "var(--color-status-high)" };

/** One tile per industry, coloured by its valuation zone, low to high. */
export function Mosaic({ zones, label }: { zones: Zone[]; label: string }) {
  const order: Zone[] = ["low", "mid", "high"];
  const sorted = [...zones].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return (
    <Frame label={label}>
      <div aria-hidden="true" className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
        {sorted.map((z, i) => (
          <span key={i} className="aspect-square rounded-[5px]" style={{ background: ZONE[z] }} />
        ))}
      </div>
    </Frame>
  );
}
