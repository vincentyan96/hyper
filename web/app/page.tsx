import DataDates from "@/components/DataDates";
import Footnote from "@/components/Footnote";
import ModuleList from "@/components/ModuleList";
import { homeModules } from "@/components/home/modules";
import { moduleLabels } from "@/components/market/modules";
import { getCopy, t } from "@/lib/data";

export default function Home() {
  const copy = getCopy();
  return (
    <div className="wide-page space-y-8 sm:space-y-10">
      <h1 className="sr-only">{t(copy, "site_name")}</h1>
      <ModuleList page="home" items={homeModules().items} labels={moduleLabels()} bento loose />
      <DataDates copy={copy} />
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </div>
  );
}
