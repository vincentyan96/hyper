// 產業面 tab: 產業生命週期 and 競爭護城河 (server components). Past figures and the annual report's
// own words only; no score and no forecast.
import Collapsible from "@/components/Collapsible";
import type { Fold } from "@/components/StockAnalysis";
import { t } from "@/lib/data";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import type { Copy, GroupTile, IndustryView, WorkingDays } from "@/lib/types";

type Item = { topic: string; text: string; quote: string };

function ReportItems({ items, copy }: { items: Item[]; copy: Copy }) {
  if (items.length === 0) return null;
  const topics = [...new Set(items.map((i) => i.topic))];
  return (
    <div className="space-y-3">
      {topics.map((topic) => (
        <div key={topic}>
          <h4 className="text-sm font-semibold text-ink">{t(copy, `iv_topic_${topic}`)}</h4>
          <ul className="mt-1 space-y-2">
            {items
              .filter((i) => i.topic === topic)
              .map((i) => (
                <li key={i.text} className="text-sm leading-relaxed text-ink-soft">
                  {i.text}
                  <details className="mt-0.5 text-xs text-muted">
                    <summary className="cursor-pointer select-none">{t(copy, "iv_quote")}</summary>
                    <p className="mt-1 border-l-2 border-rule pl-2">{i.quote}</p>
                  </details>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ReportHead({ report, copy }: { report: NonNullable<IndustryView["report"]>; copy: Copy }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted">
      <span className="rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand">{t(copy, "cr_badge")}</span>
      {t(copy, "iv_report_title", { year: report.report_year })}
      <a href={report.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
        {t(copy, "cr_source_link")} ↗
      </a>
    </p>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="shrink-0 text-right text-sm font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}

export function LifecyclePanel({
  view,
  group,
  copy,
  fold,
}: {
  view: IndustryView | null | undefined;
  group: GroupTile | null | undefined;
  copy: Copy;
  fold: Fold;
}) {
  const life = group?.lifecycle;
  const report = view?.report;
  return (
    <Collapsible id="lifecycle" title={t(copy, "industry_lifecycle_title")} {...fold}>
      <div className="space-y-4">
        {group && (
          <div>
            <p className="text-sm text-muted">{t(copy, "iv_group", { name: group.name })}</p>
            {life ? (
              <>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">
                  {life.stage ? t(copy, `iv_stage_${life.stage}`) : "—"}
                </p>
                <p className="text-xs text-muted">{t(copy, life.stage ? "iv_stage_rule" : "iv_stage_none")}</p>
                <dl className="mt-2 divide-y divide-rule">
                  <Row
                    label={t(copy, "iv_cagr", { from: life.cagr_from, to: life.cagr_to })}
                    value={life.cagr === null ? "—" : formatPercent(life.cagr)}
                  />
                  <Row label={t(copy, "iv_ttm_yoy")} value={formatPercent(life.ttm_yoy)} />
                </dl>
                <p className="mt-1 text-xs text-muted">
                  {t(copy, "iv_companies", { count: life.companies, members: life.members })}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-ink-soft">{t(copy, "iv_none")}</p>
            )}
          </div>
        )}
        {report ? (
          <div className="space-y-3">
            <ReportHead report={report} copy={copy} />
            {report.stage.value !== "未提及" && (
              <div>
                <h4 className="text-sm font-semibold text-ink">{t(copy, "iv_report_stage")}</h4>
                <p className="mt-1 text-sm text-ink-soft">
                  {report.stage.value}：「{report.stage.quote}」
                </p>
              </div>
            )}
            <ReportItems items={report.lifecycle} copy={copy} />
            <p className="text-xs leading-relaxed text-muted">{t(copy, "iv_report_note")}</p>
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t(copy, "iv_report_none")}</p>
        )}
        <p className="text-xs text-muted">{t(copy, "iv_note")}</p>
      </div>
    </Collapsible>
  );
}

function days(v: number | null, copy: Copy): string {
  return v === null ? "—" : t(copy, "iv_days_unit", { days: formatNumber(v, 0) });
}

function DaysTable({ now, ago, copy }: { now: WorkingDays; ago: WorkingDays | null; copy: Copy }) {
  const rows = ["receivable", "payable", "inventory", "cycle"] as const;
  return (
    <table className="mt-2 w-full text-sm tabular-nums">
      <thead>
        <tr className="text-xs text-muted">
          <th className="py-1 text-left font-normal" />
          <th className="py-1 text-right font-normal">{now.period}</th>
          {ago && <th className="py-1 text-right font-normal">{t(copy, "iv_days_ago", { period: ago.period })}</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-rule">
        {rows.map((k) => (
          <tr key={k}>
            <td className="py-1.5 text-ink-soft">{t(copy, `iv_days_${k}`)}</td>
            <td className="py-1.5 text-right text-ink">{days(now[k], copy)}</td>
            {ago && <td className="py-1.5 text-right text-ink-soft">{days(ago[k], copy)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MoatPanel({ view, copy, fold }: { view: IndustryView | null | undefined; copy: Copy; fold: Fold }) {
  const m = view?.margin;
  const s = view?.cost_shock;
  const w = view?.working_days;
  const report = view?.report;
  return (
    <Collapsible id="moat" title={t(copy, "industry_moat_title")} {...fold}>
      <div className="space-y-5">
        <section>
          <h3 className="text-sm font-semibold text-ink">
            {m ? t(copy, "iv_margin_title", { from: m.from, to: m.to }) : t(copy, "iv_margin_title", { from: "—", to: "—" })}
          </h3>
          {m ? (
            <dl className="mt-1 divide-y divide-rule">
              <Row label={t(copy, "iv_margin_latest")} value={formatPercent(m.latest)} />
              <Row label={t(copy, "iv_margin_mean")} value={formatPercent(m.mean)} />
              <Row label={t(copy, "iv_margin_range")} value={`${formatPercent(m.low)}–${formatPercent(m.high)}`} />
              <Row label={t(copy, "iv_margin_stdev")} value={`${formatOneDecimal(m.stdev * 100)} 個百分點`} />
            </dl>
          ) : (
            <p className="mt-1 text-sm text-ink-soft">{t(copy, "iv_none")}</p>
          )}
        </section>
        {s && (
          <section>
            <h3 className="text-sm font-semibold text-ink">{t(copy, "iv_shock_title")}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {t(copy, "iv_shock_body", {
                shock_from: s.shock[0],
                shock_to: s.shock[1],
                shock: formatPercent(s.shock_margin),
                base: formatPercent(s.base_margin),
                change: `${s.change >= 0 ? "+" : "−"}${formatOneDecimal(Math.abs(s.change) * 100)}`,
              })}
            </p>
          </section>
        )}
        {w?.now && (
          <section>
            <h3 className="text-sm font-semibold text-ink">{t(copy, "iv_days_title")}</h3>
            <DaysTable now={w.now} ago={w.year_ago} copy={copy} />
          </section>
        )}
        {report ? (
          <section className="space-y-3">
            <ReportHead report={report} copy={copy} />
            <ReportItems items={report.moat} copy={copy} />
            <p className="text-xs leading-relaxed text-muted">{t(copy, "iv_report_note")}</p>
          </section>
        ) : (
          <p className="text-sm text-ink-soft">{t(copy, "iv_report_none")}</p>
        )}
        <p className="text-xs text-muted">{t(copy, "iv_note")}</p>
      </div>
    </Collapsible>
  );
}
