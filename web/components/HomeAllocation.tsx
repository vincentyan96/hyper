import type { Allocation, AllocationTier } from "@/lib/allocation/allocation";
import { t } from "@/lib/data";
import { formatPercent } from "@/lib/format";
import type { Copy } from "@/lib/types";

// "參考持股比例" on the home page and 我的持股: cash share, then a stacked bar and list of
// cash / Taiwan stocks, the reason for the split and the disclaimer. Segments are told apart by
// their labels and brand tone steps, not red/green (price colours).
const PARTS = [
  { key: "cash", tone: "bg-brand/30" },
  { key: "tw", tone: "bg-brand" },
] as const;

const pct0 = (v: number) => `${Math.round(v * 100)}%`;

export default function HomeAllocation({
  allocation,
  tiers,
  zone,
  copy,
}: {
  allocation: Allocation | null;
  tiers: readonly AllocationTier[];
  /** copy label of the market P/E zone (歷史偏低／中間／歷史偏高) */
  zone: string | null;
  copy: Copy;
}) {
  if (!allocation)
    return (
      <div className="space-y-2">
        <p className="rounded-xl bg-paper p-4 text-sm text-ink-soft">
          {t(copy, "home_alloc_empty")}
        </p>
        <p className="text-xs leading-relaxed text-muted">
          {t(copy, "home_alloc_disclaimer")}
        </p>
      </div>
    );

  const rule = tiers
    .map((tier, i) =>
      tier.below !== null
        ? t(copy, "home_alloc_rule_below", {
            below: pct0(tier.below),
            cash: pct0(tier.cash),
          })
        : t(copy, "home_alloc_rule_rest", {
            from: pct0(tiers[i - 1]?.below ?? 0),
            cash: pct0(tier.cash),
          }),
    )
    .join("；");

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-paper p-4">
        <p className="text-[13px] text-muted">{t(copy, "home_alloc_cash_title")}</p>
        <p className="mt-1 font-display text-[26px] font-semibold tabular-nums tracking-tight text-ink">
          {formatPercent(allocation.cash)}
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-[13px] text-muted">{t(copy, "home_alloc_split_title")}</p>
        <div
          className="flex h-3 overflow-hidden rounded-full bg-paper"
          aria-hidden="true"
        >
          {PARTS.map((p) => (
            <span
              key={p.key}
              className={p.tone}
              style={{ width: `${allocation[p.key] * 100}%` }}
            />
          ))}
        </div>
        <ul className="divide-y divide-rule">
          {PARTS.map((p) => (
            <li
              key={p.key}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <span className="flex items-center gap-2 text-ink">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${p.tone}`}
                  aria-hidden="true"
                />
                {t(copy, `home_alloc_${p.key}`)}
              </span>
              <span className="tabular-nums text-ink">
                {formatPercent(allocation[p.key])}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1.5 text-sm leading-relaxed text-ink-soft">
        <p>
          {t(copy, "home_alloc_reason", {
            pct: formatPercent(allocation.percentile),
            zone: zone ?? "",
            cash: formatPercent(allocation.cash),
            tw: formatPercent(allocation.tw),
          })}
        </p>
        <p className="text-xs text-muted">{t(copy, "home_alloc_rule", { rule })}</p>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        {t(copy, "home_alloc_disclaimer")}
      </p>
    </div>
  );
}
