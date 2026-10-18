import LightBadge from "@/components/LightBadge";
import { formatHundredMillion, formatNumber, formatPercent } from "@/lib/format";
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
}

export default function HealthCard({ item, labels, detailsLabel }: Props) {
  const values = Object.entries(item.values).filter(([key]) => key in VALUE_FORMAT && key in labels);
  return (
    <details className="group rounded-2xl border border-gray-200 bg-white shadow-sm open:shadow">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-gray-900">{item.title}</h3>
          <p className="mt-1 text-[15px] leading-relaxed text-gray-700">{item.text}</p>
          {values.length > 0 && (
            <p className="mt-2 text-sm font-medium text-blue-700">
              {detailsLabel} <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-180">▾</span>
            </p>
          )}
        </div>
        <LightBadge light={item.light} label={item.light_label} />
      </summary>
      {values.length > 0 && (
        <div className="border-t border-gray-100 px-4 pb-4 pt-3">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            {values.map(([key, value]) => (
              <div key={key} className="flex items-baseline justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                <dt className="text-sm text-gray-600">{labels[key]}</dt>
                <dd className="font-mono text-sm font-semibold tabular-nums text-gray-900">{VALUE_FORMAT[key](value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </details>
  );
}
