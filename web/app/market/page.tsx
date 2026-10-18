import type { Metadata } from "next";

import IndexChart from "@/components/IndexChartLazy";
import PercentileBar from "@/components/PercentileBar";
import { getCopy, getMarket, t } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Copy, MarketDoc, Zone } from "@/lib/types";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "market_title") };

function signed(fraction: number | null): string {
  if (fraction === null) return "—";
  return `${fraction > 0 ? "+" : ""}${formatPercent(fraction)}`;
}

function SectionTitle({ id, title, aside }: { id: string; title: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between border-b border-ink pb-2">
      <h2 id={id} className="text-sm font-semibold tracking-wider text-ink">
        {title}
      </h2>
      {aside && <span className="text-xs tabular-nums text-muted">{aside}</span>}
    </div>
  );
}

export default function MarketPage() {
  const market = getMarket();
  return (
    <article className="space-y-12">
      <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "market_title")}</h1>
      {market.index && <IndexSection index={market.index} copy={copy} />}
      {market.thermometer && <ThermometerSection market={market} copy={copy} />}
      <IndustrySection market={market} copy={copy} />
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}

function IndexSection({ index, copy }: { index: NonNullable<MarketDoc["index"]>; copy: Copy }) {
  const stats: [string, string][] = [
    [t(copy, "market_change"), `${index.change !== null && index.change > 0 ? "+" : ""}${formatNumber(index.change)}（${signed(index.change_pct)}）`],
    [t(copy, "market_ytd"), signed(index.ytd)],
    [t(copy, "market_one_year"), signed(index.one_year)],
    [t(copy, "market_total_return", { years: index.years }), signed(index.total_return_years)],
    [t(copy, "market_from_high"), signed(index.from_high_52w)],
    [t(copy, "market_from_low"), signed(index.from_low_52w)],
  ];
  return (
    <section aria-labelledby="index" className="space-y-5">
      <SectionTitle id="index" title={t(copy, "market_index_title")} aside={t(copy, "market_date", { date: index.as_of })} />
      <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">{formatNumber(index.close)}</p>
      <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
        {stats.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium tabular-nums text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <figure aria-label={t(copy, "market_chart_aria", { years: index.years })}>
        <IndexChart series={index.series} label={t(copy, "market_index_title")} />
      </figure>
      <p className="text-xs tabular-nums text-muted">
        {t(copy, "market_range", { low: formatNumber(index.low_52w), high: formatNumber(index.high_52w) })}
      </p>
    </section>
  );
}

function ThermometerSection({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const th = market.thermometer!;
  const max = Math.max(...th.histogram, 1);
  const zoneLabel = (z: Zone) => t(copy, `percentile_${z}`);
  return (
    <section aria-labelledby="thermo" className="space-y-5">
      <SectionTitle id="thermo" title={t(copy, "market_thermo_title")} />
      <div className="flex items-end justify-between gap-4">
        <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">{formatPercent(th.median)}</p>
        <p className="pb-1 text-base font-semibold text-accent">{t(copy, `zone_full_${th.zone}`)}</p>
      </div>
      <PercentileBar
        percentile={th.median}
        lowBelow={market.low_below}
        highAbove={market.high_above}
        labels={{ low: zoneLabel("low"), mid: zoneLabel("mid"), high: zoneLabel("high") }}
      />
      <p className="text-[15px] text-ink-soft">
        {t(copy, "market_thermo_summary", {
          count: th.count,
          median: formatPercent(th.median),
          label: t(copy, `zone_full_${th.zone}`),
        })}
      </p>
      <p className="text-sm tabular-nums text-ink-soft">{t(copy, "market_thermo_zones", th.zones)}</p>
      <figure className="space-y-2">
        <figcaption className="text-xs text-muted">{t(copy, "market_thermo_hist")}</figcaption>
        <div className="flex h-24 items-end gap-1" role="img" aria-label={th.histogram.map((n, i) => `${i * 10}–${(i + 1) * 10}%：${n}`).join("，")}>
          {th.histogram.map((n, i) => {
            const mid = (i + 0.5) / th.histogram.length;
            // neutral tones: the outer zones are only darker, not colored good/bad
            const tone = mid < market.low_below || mid > market.high_above ? "bg-accent/70" : "bg-accent/35";
            return (
              <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] tabular-nums text-muted">{n}</span>
                <div className={`w-full ${tone}`} style={{ height: `${(n / max) * 72}px` }} />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] tabular-nums text-muted">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </figure>
      <p className="text-xs leading-relaxed text-muted">{t(copy, "market_thermo_note")}</p>
    </section>
  );
}

function IndustrySection({ market, copy }: { market: MarketDoc; copy: Copy }) {
  return (
    <section aria-labelledby="industries" className="space-y-3">
      <SectionTitle id="industries" title={t(copy, "market_industry_title")} />
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-2 text-left font-normal">{t(copy, "market_industry_name")}</th>
            <th scope="col" className="py-2 text-right font-normal">{t(copy, "market_industry_count")}</th>
            <th scope="col" className="py-2 pl-4 text-left font-normal">{t(copy, "market_industry_median")}</th>
            <th scope="col" className="py-2 text-right font-normal">{t(copy, "market_industry_zones")}</th>
          </tr>
        </thead>
        <tbody>
          {market.industries.map((ind) => (
            <tr key={ind.industry} className="border-b border-rule last:border-b-0">
              <td className="py-2 text-ink">{ind.industry}</td>
              <td className="py-2 text-right tabular-nums text-muted">{ind.count}</td>
              <td className="py-2 pl-4">
                {ind.median !== null ? (
                  <span className="flex items-center gap-2">
                    <span className="relative h-1.5 w-16 bg-rule" aria-hidden="true">
                      <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${ind.median * 100}%` }} />
                    </span>
                    <span className="tabular-nums text-ink-soft">{formatPercent(ind.median)}</span>
                  </span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="py-2 text-right tabular-nums text-muted">
                {ind.zones.low}／{ind.zones.mid}／{ind.zones.high}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">{t(copy, "market_industry_note")}</p>
    </section>
  );
}
