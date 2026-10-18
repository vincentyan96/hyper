import type { Metadata } from "next";
import Link from "next/link";

import HealthCard from "@/components/HealthCard";
import RiverChartLazy from "@/components/RiverChartLazy";
import { fill, getCopy, getIndex, getStock, t } from "@/lib/data";
import type { Copy, Stock } from "@/lib/types";

// Only stocks in index.json exist; any other code is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getIndex().map((s) => ({ code: s.code }));
}

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  const stock = getStock(code);
  return { title: `${stock.name} ${stock.code}`, description: stock.overview?.text ?? stock.valuation.summary };
}

export default async function StockPage({ params }: Params) {
  const { code } = await params;
  const stock = getStock(code);
  const copy = getCopy();

  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm text-gray-600">
          <span className="font-mono">{stock.code}</span>
          <span aria-hidden="true"> · </span>
          {stock.industry}
          <span aria-hidden="true"> · </span>
          {stock.market === "twse" ? "上市" : "上櫃"}
        </p>
        <h1 className="text-3xl font-bold text-gray-900">{stock.name}</h1>
        {stock.overview && <p className="text-lg font-semibold text-gray-800">{stock.overview.text}</p>}
      </header>

      <HealthSection stock={stock} copy={copy} />
      <ValuationSection stock={stock} copy={copy} />
      <ShareEvents stock={stock} copy={copy} />
      <Footer stock={stock} copy={copy} />
    </article>
  );
}

function HealthSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <section aria-labelledby="health" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="health" className="text-xl font-bold text-gray-900">
          {t(copy, "health_title")}
        </h2>
        {stock.financials_period && <p className="text-sm text-gray-600">{t(copy, "health_period", { period: stock.financials_period })}</p>}
      </div>
      {stock.supported ? (
        <div className="space-y-3">
          {stock.health.map((item) => (
            <HealthCard key={item.dimension} item={item} labels={copy.ui.value_labels} detailsLabel={t(copy, "show_details")} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-gray-200 bg-white p-4 text-gray-700">{stock.unsupported_reason}</p>
      )}
    </section>
  );
}

function ValuationSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  const v = stock.valuation;
  return (
    <section aria-labelledby="valuation" className="space-y-3">
      <h2 id="valuation" className="text-xl font-bold text-gray-900">
        {t(copy, "valuation_title")}
      </h2>
      <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <p className="text-[17px] font-semibold leading-relaxed text-gray-900">{v.summary}</p>
        {v.dividend_yield_text && <p className="text-gray-700">{v.dividend_yield_text}</p>}
        {v.available && v.series.length > 0 && (
          <figure aria-label={t(copy, "chart_aria", { years: v.years ?? "", metric: v.metric_name })}>
            <RiverChartLazy
              series={v.series}
              labels={{
                price: t(copy, "chart_price"),
                inner: t(copy, "chart_band_inner"),
                outer: t(copy, "chart_band_outer"),
                median: t(copy, "chart_median"),
              }}
            />
          </figure>
        )}
        {v.notes.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-gray-600">
            {v.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function ShareEvents({ stock, copy }: { stock: Stock; copy: Copy }) {
  if (stock.share_events.length === 0 && stock.warnings.length === 0) return null;
  return (
    <section aria-labelledby="events" className="space-y-2 text-sm text-gray-600">
      <h2 id="events" className="font-semibold text-gray-800">
        {t(copy, "share_events_title")}
      </h2>
      <p>{t(copy, "share_events_body")}</p>
      <ul className="list-disc space-y-1 pl-5">
        {stock.share_events.map((e) => (
          <li key={`${e.date}-${e.kind}`}>
            {e.date} {copy.ui.share_event_kinds[e.kind]}（1 股換算 {e.ratio} 股）
          </li>
        ))}
        {stock.warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </section>
  );
}

function Footer({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <footer className="space-y-3 border-t border-gray-200 pt-6 text-sm leading-relaxed text-gray-600">
      <p>
        {t(copy, "data_date", { date: stock.as_of })}
        {stock.financials_period && (
          <>
            <span aria-hidden="true">　</span>
            {fill(t(copy, "financials_date"), { period: stock.financials_period })}
          </>
        )}
      </p>
      <div>
        <p className="font-semibold text-gray-700">{t(copy, "sources_title")}</p>
        <ul className="list-disc pl-5">
          {stock.sources.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <p className="rounded-xl bg-gray-100 p-3 text-gray-700">{stock.disclaimer}</p>
      <Link href="/" className="inline-block font-medium text-blue-700 underline-offset-4 hover:underline">
        ← {t(copy, "home_link")}
      </Link>
    </footer>
  );
}
