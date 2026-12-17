import { Activity, Banknote, ShieldCheck, TrendingUp } from "lucide-react";

import HistoryBars from "@/components/HistoryBars";
import Mood, { MoodTitle } from "@/components/Mood";
import { Label } from "@/components/Term";
import { getContent } from "@/lib/content";
import {
  formatHundredMillion,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { THEME } from "@/lib/theme";
import type { HealthItem, MetricExplain } from "@/lib/types";

const VALUE_FORMAT: Record<string, (v: number | null) => string> = {
  revenue_yoy: formatPercent,
  eps_ttm_yoy: formatPercent,
  debt_ratio: formatPercent,
  current_ratio: formatPercent,
  eps_ttm: (v) => formatNumber(v),
  ratio: (v) => (v === null ? "—" : `${formatNumber(v)} 倍`),
  ocf_ttm: formatHundredMillion,
  net_income_ttm: formatHundredMillion,
  positive_quarters: (v) => (v === null ? "—" : `${v} / 8`),
};

const PRIMARY: Record<HealthItem["dimension"], string> = {
  growth: "revenue_yoy",
  quality: "ratio",
  safety: "debt_ratio",
  stability: "positive_quarters",
};

// One metric opened in place, in the ⓘ order of readability spec article 1: what it is, why it
// matters, where it is now, how it is computed, and the disclaimer.
function MetricBody({ k, item }: { k: string; item: MetricExplain }) {
  const c = getContent();
  const ind = c.indicators[k];
  const head = "block text-xs font-medium text-muted";
  return (
    <div className="space-y-2.5 rounded-xl bg-paper p-3 text-[13px] leading-relaxed text-ink-soft">
      <p>
        <span className={head}>{c.labels.what}</span>
        <span className="block text-[14px] font-medium text-ink">
          {ind.what}
        </span>
      </p>
      <p>
        <span className={head}>{c.labels.why}</span>
        {ind.why}
      </p>
      <p>
        <span className={head}>{c.labels.now}</span>
        <span className="block font-medium text-ink">
          {item.example}
        </span>
      </p>
      <details>
        <summary className="cursor-pointer text-xs font-medium text-brand">
          {c.labels.calc}
        </summary>
        <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
          <li>{ind.calc}</li>
          {(item.rules ?? []).map((r) => (
            <li key={r}>{r}</li>
          ))}
          <li className="text-muted">
            {c.labels.source}：{ind.source}
          </li>
          <li className="text-muted">
            {c.labels.update}：{ind.update}
          </li>
        </ul>
      </details>
      <p className="border-t border-rule pt-2 text-xs text-muted">
        {c.disclaimer}
      </p>
    </div>
  );
}

const ICON = { growth: TrendingUp, quality: Banknote, safety: ShieldCheck, stability: Activity } as const;
const TONE = {
  growth: "text-market bg-market/10",
  quality: "text-portfolio bg-portfolio/10",
  safety: "text-etf bg-etf/10",
  stability: "text-stock bg-stock/10",
} as const;
const MOOD_FILL = { green: "var(--color-good)", yellow: "var(--color-fair)", red: "var(--color-poor)" } as const;

function primaryKey(item: HealthItem): string | null {
  return PRIMARY[item.dimension] in item.values ? PRIMARY[item.dimension] : null;
}

/** Eight tiny bars of the item's history, zero line included; the latest bar takes the mood colour. */
function Spark({ item }: { item: HealthItem }) {
  const pts = item.history?.points ?? [];
  if (pts.length < 2) return null;
  const W = 120;
  const H = 30;
  const vals = pts.map((p) => p.value);
  const hi = Math.max(0, ...vals);
  const lo = Math.min(0, ...vals);
  const span = hi - lo || 1;
  const y = (v: number) => ((hi - v) / span) * H;
  const slot = W / pts.length;
  const last = item.mood ? MOOD_FILL[item.mood] : THEME.brand;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden="true" className="mt-2 block">
      {pts.map((p, i) => {
        const a = y(Math.max(p.value, 0));
        const b = y(Math.min(p.value, 0));
        return (
          <rect
            key={p.period}
            x={i * slot + slot * 0.18}
            width={slot * 0.64}
            y={a}
            height={Math.max(b - a, 1)}
            rx={1.5}
            fill={i === pts.length - 1 ? last : THEME.brandSoft}
          />
        );
      })}
    </svg>
  );
}

/** 財報健檢 tile: icon and title, the headline number, the face, eight quarters as tiny bars. */
export function HealthTile({
  item,
  labels,
  peerMedianLabel,
}: {
  item: HealthItem;
  labels: Record<string, string>;
  peerMedianLabel: string;
}) {
  const Icon = ICON[item.dimension];
  const key = primaryKey(item);
  const peer = key ? item.peers?.[key] : undefined;
  return (
    <>
      <span className="flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
          <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ${TONE[item.dimension]}`} aria-hidden="true">
            <Icon size={14} />
          </span>
          <span className="truncate">{item.title}</span>
        </span>
        <Mood level={item.mood ?? null} compact />
      </span>
      <span className="mt-2 block font-display text-2xl font-semibold tabular-nums leading-none text-ink">
        {key ? VALUE_FORMAT[key](item.values[key]) : "—"}
      </span>
      {key && labels[key] && <span className="mt-1 block truncate text-[11px] text-muted">{labels[key]}</span>}
      <Spark item={item} />
      {peer && (
        <span className="mt-1 block truncate text-[11px] tabular-nums text-muted">
          {peerMedianLabel} {peer.median_text}
        </span>
      )}
    </>
  );
}

/** The opened tile: the item's sentence, the eight-quarter chart, and each metric with its notes. */
export function HealthDetail({
  item,
  labels,
  detailsLabel,
  peerMedianLabel,
}: {
  item: HealthItem;
  labels: Record<string, string>;
  detailsLabel: string;
  peerMedianLabel: string;
}) {
  const values = Object.entries(item.values).filter(
    ([key]) => key in VALUE_FORMAT && key in labels,
  );
  const explain = new Map((item.details ?? []).map((d) => [d.key, d]));
  const content = getContent();
  return (
    <div className="space-y-3">
      <h3>
        <MoodTitle title={item.title} level={item.mood} className="font-semibold text-ink" />
      </h3>
      <p className="text-sm leading-relaxed text-ink-soft">{item.text}</p>
      {item.history && <HistoryBars history={item.history} />}
      {values.length > 0 && (
        <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2" aria-label={detailsLabel}>
          {values.map(([key, value]) => {
            const ex = explain.get(key);
            const row = (
              <>
                <span className="text-muted">
                  {key in content.indicators ? <Label k={key} /> : labels[key]}
                </span>
                <span className="text-right">
                  <span className="font-medium tabular-nums text-ink">{VALUE_FORMAT[key](value)}</span>
                  {item.peers?.[key] && (
                    <span className="block text-xs tabular-nums text-muted">
                      {peerMedianLabel} {item.peers[key].median_text}
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <li key={key} className="border-t border-dashed border-rule py-2 text-sm">
                {ex ? (
                  <details className="group/m">
                    <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      {row}
                    </summary>
                    <div className="mt-2">
                      {key in content.indicators ? (
                        <MetricBody k={key} item={ex} />
                      ) : (
                        <p className="rounded-xl bg-paper p-3 text-[13px] text-ink-soft">
                          {ex.what} {ex.example}
                        </p>
                      )}
                    </div>
                  </details>
                ) : (
                  <div className="flex items-baseline justify-between gap-3">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {item.history && <p className="text-xs text-muted">{item.history.note}</p>}
    </div>
  );
}
