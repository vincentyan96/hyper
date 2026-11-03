import HistoryBars from "@/components/HistoryBars";
import MoodIcon from "@/components/MoodIcon";
import { Label } from "@/components/Term";
import { getContent } from "@/lib/content";
import {
  formatHundredMillion,
  formatNumber,
  formatPercent,
} from "@/lib/format";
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
// matters, where it is now (with the mood face icon), how it is computed, and the disclaimer.
function MetricBody({ k, item }: { k: string; item: MetricExplain }) {
  const c = getContent();
  const ind = c.indicators[k];
  const head = "block text-xs font-medium text-muted";
  const mood = item.status ? c.mood[item.status] : null;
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
          {mood && (
            <span className="mr-1.5 whitespace-nowrap">
              <MoodIcon level={item.status!} /> {mood.word}
            </span>
          )}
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

interface Props {
  item: HealthItem;
  labels: Record<string, string>;
  detailsLabel: string;
  peerMedianLabel: string;
}

export default function HealthRow({
  item,
  labels,
  detailsLabel,
  peerMedianLabel,
}: Props) {
  const values = Object.entries(item.values).filter(
    ([key]) => key in VALUE_FORMAT && key in labels,
  );
  const explain = new Map((item.details ?? []).map((d) => [d.key, d]));
  const content = getContent();
  // the card's headline number: the dimension's primary metric (compute/industry.py PRIMARY_METRIC)
  const key = PRIMARY[item.dimension] in item.values ? PRIMARY[item.dimension] : null;
  const status = key ? explain.get(key)?.status ?? null : null;
  const peer = key ? item.peers?.[key] : undefined;
  return (
    <details className="group border-b border-rule last:border-b-0">
      <summary className="cursor-pointer list-none py-4 [&::-webkit-details-marker]:hidden">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-ink">{item.title}</h3>
          <span className="flex items-center gap-2">
            {key && (
              <span className="text-lg font-semibold tabular-nums text-ink">
                {status && (
                  <span className="mr-1 align-[-2px]" role="img" aria-label={content.mood[status].word}>
                    <MoodIcon level={status} />
                  </span>
                )}
                {VALUE_FORMAT[key](item.values[key])}
              </span>
            )}
            {values.length > 0 && (
              <svg
                aria-hidden="true"
                width="10"
                height="10"
                viewBox="0 0 10 10"
                className="text-muted transition-transform group-open:rotate-180"
              >
                <path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            )}
          </span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{item.text}</p>
        {peer && (
          <p className="mt-1.5">
            <span className="inline-block rounded-full bg-paper px-2 py-0.5 text-[11px] tabular-nums text-muted">
              {peerMedianLabel} {peer.median_text}
            </span>
          </p>
        )}
      </summary>
      {values.length > 0 && (
        <div className="mb-4 space-y-4">
          {item.history && <HistoryBars history={item.history} />}
          <ul
            className="grid grid-cols-1 gap-x-8 sm:grid-cols-2"
            aria-label={detailsLabel}
          >
            {values.map(([key, value]) => {
              const ex = explain.get(key);
              const row = (
                <>
                  <span className="text-muted">
                    {key in content.indicators ? (
                      <Label k={key} />
                    ) : (
                      labels[key]
                    )}
                  </span>
                  <span className="text-right">
                    <span className="font-medium tabular-nums text-ink">
                      {ex?.status && (
                        <span
                          className="mr-1"
                          role="img"
                          aria-label={content.mood[ex.status].word}
                        >
                          <MoodIcon level={ex.status} />
                        </span>
                      )}
                      {VALUE_FORMAT[key](value)}
                    </span>
                    {item.peers?.[key] && (
                      <span className="block text-xs tabular-nums text-muted">
                        {peerMedianLabel} {item.peers[key].median_text}
                      </span>
                    )}
                  </span>
                </>
              );
              return (
                <li
                  key={key}
                  className="border-t border-dashed border-rule py-2 text-sm"
                >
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
                    <div className="flex items-baseline justify-between gap-3">
                      {row}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {item.history && (
            <p className="text-xs text-muted">{item.history.note}</p>
          )}
        </div>
      )}
    </details>
  );
}
