import Search from "@/components/Search";
import { getCopy, getIndex, t } from "@/lib/data";

export default function Home() {
  const copy = getCopy();
  const stocks = getIndex();
  return (
    <div className="space-y-6">
      <section className="space-y-3 pt-4">
        <h1 className="text-2xl font-bold leading-snug text-gray-900">{t(copy, "tagline")}</h1>
        <p className="text-gray-600">{t(copy, "search_hint", { count: stocks.length })}</p>
      </section>
      <Search
        stocks={stocks}
        placeholder={t(copy, "search_placeholder")}
        label={t(copy, "search_label")}
        emptyTemplate={t(copy, "search_empty")}
      />
      <p className="pt-8 text-sm leading-relaxed text-gray-500">{copy.disclaimer}</p>
    </div>
  );
}
