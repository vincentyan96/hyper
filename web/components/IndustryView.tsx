// 產業面 tab: 產業生命週期 and 競爭護城河 (server components). Past figures and the annual report's
// own words only; no score and no forecast.
import Collapsible from "@/components/Collapsible";
import SimpleBars from "@/components/SimpleBars";
import StarNote from "@/components/StarNote";
import type { Fold } from "@/components/StockAnalysis";
import { t } from "@/lib/data";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import type { Copy, GroupTile, IndustryView, WorkingDays } from "@/lib/types";

type Item = { topic: string; text: string; quote: string };

function ReportItems({ items, copy }: { items: Item[]; copy: Copy }) {
  if (items.length === 0) return null;
  const topics = [...new Set(items.map((i) => i.topic))];
  return (
    <ul className="space-y-2.5">
      {topics.map((topic) => {
        const list = items.filter((i) => i.topic === topic);
        return (
          <li key={topic} className="text-sm leading-relaxed text-ink-soft">
            <span className="font-semibold text-ink">{t(copy, `iv_topic_${topic}`)}｜</span>
            {list[0].text}
            <details className="mt-0.5 text-xs text-muted">
              <summary className="cursor-pointer select-none">
                {list.length > 1 ? t(copy, "iv_more", { count: list.length - 1 }) : t(copy, "iv_quote")}
              </summary>
              <div className="mt-1 space-y-1.5 border-l-2 border-rule pl-2">
                {list.map((i, n) => (
                  <p key={i.text}>
                    {n > 0 && <span className="block text-sm text-ink-soft">{i.text}</span>}
                    {t(copy, "iv_quote")}：「{i.quote}」
                  </p>
                ))}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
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
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
              {t(copy, "iv_group", { name: group.name })}
              {life?.stage && (
                <span className="rounded-full bg-brand/10 px-3 py-0.5 font-semibold text-brand">{t(copy, `iv_stage_${life.stage}`)}</span>
              )}
            </p>
            {life ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Stat label={t(copy, "iv_cagr", { from: life.cagr_from, to: life.cagr_to })} value={life.cagr === null ? "—" : signed(life.cagr)} />
                  <Stat label={t(copy, "iv_ttm_yoy")} value={signed(life.ttm_yoy)} />
                </div>
                <div className="mt-3">
                  <SimpleBars
                    categories={life.years.map((y) => String(y.year))}
                    series={[{ name: t(copy, "iv_group_revenue"), color: "var(--color-market)", values: life.years.map((y) => y.revenue) }]}
                    format={(v) => formatNumber(v / 1e8, 0)}
                    label={t(copy, "iv_group_revenue_aria", { name: group.name })}
                  />
                  <p className="text-xs text-muted">{t(copy, "iv_group_revenue_note")}</p>
                </div>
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
                  {report.stage.value}
                </p>
              </div>
            )}
            <ReportItems items={report.lifecycle} copy={copy} />
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t(copy, "iv_report_none")}</p>
        )}
        <Notes copy={copy}>
          {life && (
            <span className="block">
              {t(copy, life.stage ? "iv_stage_rule" : "iv_stage_none")}
              {t(copy, "iv_companies", { count: life.companies, members: life.members })}
            </span>
          )}
        </Notes>
      </div>
    </Collapsible>
  );
}

function Notes({ copy, children }: { copy: Copy; children?: React.ReactNode }) {
  return (
    <StarNote label={t(copy, "cr_note_label")}>
      {children}
      <span className="block">{t(copy, "iv_report_note")}</span>
      <span className="block">{t(copy, "iv_note")}</span>
    </StarNote>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPercent(Math.abs(v))}`;

function DaysChart({ now, ago, copy }: { now: WorkingDays; ago: WorkingDays | null; copy: Copy }) {
  const keys = ["receivable", "payable", "inventory", "cycle"] as const;
  const series = [
    ...(ago ? [{ name: t(copy, "iv_days_ago", { period: ago.period }), color: "var(--color-rule)", values: keys.map((k) => ago[k]) }] : []),
    { name: now.period, color: "var(--color-market)", values: keys.map((k) => now[k]) },
  ];
  return (
    <div className="mt-2">
      <SimpleBars
        categories={keys.map((k) => t(copy, `iv_days_short_${k}`))}
        series={series}
        format={(v) => formatNumber(v, 0)}
        label={t(copy, "iv_days_aria")}
      />
      <p className="text-xs text-muted">{t(copy, "iv_days_unit_note")}</p>
    </div>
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
            <div className="mt-2 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Stat label={t(copy, "iv_margin_latest")} value={formatPercent(m.latest)} />
                <Stat label={t(copy, "iv_margin_mean")} value={formatPercent(m.mean)} />
              </div>
              <SimpleBars
                categories={m.series.map((q) => q.period.slice(2))}
                series={[{ name: t(copy, "iv_margin_latest"), color: "var(--color-portfolio)", values: m.series.map((q) => q.value) }]}
                format={(v) => formatOneDecimal(v * 100)}
                label={t(copy, "iv_margin_aria")}
                reference={{ value: m.mean, text: `${t(copy, "iv_margin_mean")} ${formatPercent(m.mean)}` }}
                valueLabels="ends"
                baseline="fit"
              />
            </div>
          ) : (
            <p className="mt-1 text-sm text-ink-soft">{t(copy, "iv_none")}</p>
          )}
        </section>
        {s && (
          <section>
            <h3 className="text-sm font-semibold text-ink">{t(copy, "iv_shock_title", { shock_from: s.shock[0], shock_to: s.shock[1] })}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {t(copy, "iv_shock_body", {
                shock_from: s.shock[0],
                shock_to: s.shock[1],
                shock: formatPercent(s.shock_margin),
                base: formatPercent(s.base_margin),
                change: `${s.change >= 0 ? "+" : "−"}${formatOneDecimal(Math.abs(s.change) * 100)}`,
                verdict: t(copy, s.change >= 0 ? "iv_shock_held" : "iv_shock_fell"),
              })}
            </p>
          </section>
        )}
        {w?.now && (
          <section>
            <h3 className="text-sm font-semibold text-ink">{t(copy, "iv_days_title")}</h3>
            <DaysChart now={w.now} ago={w.year_ago} copy={copy} />
          </section>
        )}
        {report ? (
          <section className="space-y-3">
            <ReportHead report={report} copy={copy} />
            <ReportItems items={report.moat} copy={copy} />
          </section>
        ) : (
          <p className="text-sm text-ink-soft">{t(copy, "iv_report_none")}</p>
        )}
        <Notes copy={copy}>
          {m && <span className="block">{t(copy, "iv_axis_note")}</span>}
          {w?.now && <span className="block">{t(copy, "iv_days_note")}</span>}
        </Notes>
      </div>
    </Collapsible>
  );
}
