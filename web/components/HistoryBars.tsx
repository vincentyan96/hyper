import { formatPercent } from "@/lib/format";
import { THEME } from "@/lib/theme";
import type { HealthItem } from "@/lib/types";

type History = NonNullable<HealthItem["history"]>;

const LINE_COLOR = { green: THEME.good, red: THEME.poor, zero: THEME.muted };

function fmt(kind: History["kind"], v: number): string {
  if (kind === "pct") return formatPercent(v);
  return v.toFixed(2);
}

// Eight bars with the light thresholds as dashed lines. Plain SVG, no chart library.
export default function HistoryBars({ history }: { history: History }) {
  const W = 320;
  const H = 144;
  const top = 20;
  const bottom = 22;
  const all = [
    ...history.points.map((p) => p.value),
    ...history.lines.map((l) => l.value),
    0,
  ];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const pad = (max - min) * 0.08 || 1;
  const hi = max + pad;
  const lo = min - (min < 0 ? pad : 0);
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (H - top - bottom);
  const slot = W / history.points.length;
  // label only the first, last, lowest and highest bars, so the chart is not a row of numbers
  const values = history.points.map((p) => p.value);
  const shown = new Set([
    0,
    values.length - 1,
    values.indexOf(Math.min(...values)),
    values.indexOf(Math.max(...values)),
  ]);
  const label = `${history.title}：${history.points.map((p) => `${p.period} ${fmt(history.kind, p.value)}`).join("，")}`;
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs text-muted">{history.title}</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={label}
      >
        {history.points.map((p, i) => {
          const y0 = y(0);
          const y1 = y(p.value);
          return (
            <g key={p.period}>
              <rect
                x={i * slot + slot * 0.22}
                width={slot * 0.56}
                y={Math.min(y0, y1)}
                height={Math.max(Math.abs(y1 - y0), 1)}
                rx={2}
                className={p.value >= 0 ? "grow-y" : "grow-y-down"}
                style={{ "--i": i } as React.CSSProperties}
                fill={p.value >= 0 ? THEME.line : THEME.neutral}
                opacity={i === history.points.length - 1 ? 1 : 0.55}
              />
              {shown.has(i) && (
                <text
                  x={i * slot + slot / 2}
                  y={(p.value >= 0 ? y1 : y1 + 13) - 4}
                  textAnchor="middle"
                  fontSize="12"
                  fill={THEME.inkSoft}
                >
                  {fmt(history.kind, p.value)}
                </text>
              )}
              <text
                x={i * slot + slot / 2}
                y={H - 4}
                textAnchor="middle"
                fontSize="12"
                fill={THEME.muted}
              >
                {p.period.slice(2)}
              </text>
            </g>
          );
        })}
        {history.lines.map((l) => (
          <g key={l.label}>
            <line
              x1={0}
              x2={W}
              y1={y(l.value)}
              y2={y(l.value)}
              stroke={LINE_COLOR[l.tone]}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            <text
              x={W - 2}
              y={y(l.value) - 3}
              textAnchor="end"
              fontSize="12"
              fill={LINE_COLOR[l.tone]}
            >
              {l.label} {l.tone !== "zero" && fmt(history.kind, l.value)}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
