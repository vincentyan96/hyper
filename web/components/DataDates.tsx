import Footnote from "@/components/Footnote";
import { getMarket, getStatus, t } from "@/lib/data";
import type { Copy } from "@/lib/types";

const md = (iso: string) => iso.slice(5, 10).replace("-", "/");

// When each table was last updated and when the next figures come out (spec B2): the sources publish
// at different hours, so the page never has one single update time.
export default function DataDates({ copy }: { copy: Copy }) {
  const m = getMarket();
  const news = getStatus().news_updated_at;
  const rows = ([
    ["price", m.index?.as_of],
    ["inst", m.foreign?.as_of],
    ["margin", m.margin?.as_of],
    ["futures", m.futures?.as_of],
    ["us", m.us[0]?.as_of],
  ] as const).flatMap(([k, v]) => (v ? [[k, md(v)] as const] : []));
  return (
    <Footnote label={t(copy, "updated_label")}>
      <table className="w-full max-w-md tabular-nums">
        <tbody>
          {[...rows, ...(news ? [["news", `${md(news)} ${news.slice(11, 16)}`] as const] : [])].map(([k, v]) => (
            <tr key={k} className="border-t border-rule first:border-0">
              <th scope="row" className="py-1.5 text-left font-normal text-ink-soft">{t(copy, `updated_${k}`)}</th>
              <td className="py-1.5 pl-3 text-right text-ink">{v}</td>
              <td className="py-1.5 pl-3 text-right">{t(copy, `updated_${k}_when`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Footnote>
  );
}
