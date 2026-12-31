import DataDates from "@/components/DataDates";
import Footnote from "@/components/Footnote";
import ModuleList from "@/components/ModuleList";
import { homeModules } from "@/components/home/modules";
import { moduleLabels } from "@/components/market/modules";
import Ticker, { type TickerItem } from "@/components/Ticker";
import { getCopy, getMarket, t } from "@/lib/data";
import { formatNumber, formatSignedPercent } from "@/lib/format";

// the closing levels of the home strip: the two Taiwan indices, then the US ones
function tickerItems(): TickerItem[] {
  const copy = getCopy();
  const m = getMarket();
  const rows: [string, number | undefined, number | null | undefined][] = [
    [t(copy, "digest_taiex"), m.index?.close, m.index?.change_pct],
    [t(copy, "digest_tpex"), m.tpex?.close, m.tpex?.change_pct],
    ...m.us.map((u): [string, number, number | undefined] => [u.name, u.close, u.change_1d]),
    [t(copy, "week_vix"), m.vix?.close, m.vix?.change_1d],
  ];
  return rows.flatMap(([name, close, change]) =>
    close == null || change == null ? [] : [{ name, value: formatNumber(close), change: formatSignedPercent(change), sign: change }],
  );
}

export default function Home() {
  const copy = getCopy();
  return (
    <div className="wide-page space-y-6 sm:space-y-10">
      <h1 className="sr-only">{t(copy, "site_name")}</h1>
      <Ticker items={tickerItems()} text={{ label: t(copy, "ticker_label"), pause: t(copy, "ticker_pause"), play: t(copy, "ticker_play") }} />
      <ModuleList page="home" items={homeModules().items} labels={moduleLabels()} />
      <DataDates copy={copy} />
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </div>
  );
}
