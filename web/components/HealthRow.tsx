import HistoryBars from "@/components/HistoryBars";
import { MetricExplainBody, QuestionMark } from "@/components/LearnList";
import LightMark from "@/components/LightMark";
import {
  formatHundredMillion,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { HealthItem } from "@/lib/types";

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

interface Props {
  item: HealthItem;
  labels: Record<string, string>;
  detailsLabel: string;
  peerMedianLabel: string;
  statusLabels: Record<string, string>;
  rulesLabel: string;
}

export default function HealthRow({
  item,
  labels,
  detailsLabel,
  peerMedianLabel,
  statusLabels,
  rulesLabel,
}: Props) {
  const values = Object.entries(item.values).filter(
    ([key]) => key in VALUE_FORMAT && key in labels,
  );
  const explain = new Map((item.details ?? []).map((d) => [d.key, d]));
  return (
    <details className="group border-b border-rule last:border-b-0">
      <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-start gap-x-4 py-4 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <h3 className="font-semibold text-ink">{item.title}</h3>
          <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
            {item.text}
          </p>
          {item.peer_text && (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {item.peer_text}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 pt-0.5">
          <LightMark
            light={item.light}
            label={item.light_label}
            showLabel
            size={11}
          />
          {values.length > 0 && (
            <svg
              aria-hidden="true"
              width="10"
              height="10"
              viewBox="0 0 10 10"
              className="text-muted transition-transform group-open:rotate-180"
            >
              <path
                d="M1 3l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          )}
        </div>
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
                  <span className="flex items-center gap-1.5 text-muted">
                    {ex && <QuestionMark />}
                    {labels[key]}
                  </span>
                  <span className="text-right">
                    <span className="font-medium tabular-nums text-ink">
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
                        <MetricExplainBody
                          item={ex}
                          statusLabels={statusLabels}
                          rulesLabel={rulesLabel}
                        />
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
