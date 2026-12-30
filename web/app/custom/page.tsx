import type { Metadata } from "next";

import AccountCard from "@/components/AccountCard";
import CustomBoard, { type Quote } from "@/components/CustomBoard";
import Footnote from "@/components/Footnote";
import { homeModules } from "@/components/home/modules";
import { figures, marketModules } from "@/components/market/modules";
import { getContent } from "@/lib/content";
import { getCopy, getEtfs, getIndex, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "custom_title") };

const quote = (q: { code: string; name: string; close: number; change_pct?: number | null }): Quote => ({
  code: q.code,
  name: q.name,
  close: q.close,
  change_pct: q.change_pct ?? null,
});

// The reader's own page (spec C1): the modules of the home, market and stock pages, picked one by one.
export default function CustomPage() {
  const home = homeModules();
  const market = marketModules();
  const mood = getContent().mood;
  return (
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero">
        <h1 className="text-[28px] font-semibold leading-tight text-ink">{t(copy, "custom_title")}</h1>
      </header>
      <AccountCard
        text={{
          account: t(copy, "auth_account"),
          signed_in_as: t(copy, "auth_signed_in_as"),
          signed_out: t(copy, "auth_signed_out"),
          sign_in: t(copy, "auth_sign_in"),
          sign_out: t(copy, "auth_sign_out"),
          sync_working: t(copy, "auth_sync_working"),
          sync_ok: t(copy, "auth_sync_ok"),
          sync_failed: t(copy, "auth_sync_failed"),
          sign_out_note: t(copy, "auth_sign_out_note"),
          sign_out_failed: t(copy, "auth_sign_out_failed"),
          privacy: t(copy, "auth_privacy"),
        }}
      />
      <CustomBoard
        catalogue={{
          home: [...home.items, ...home.parts],
          market: [...market.summary, ...market.analysis],
          figures,
          stocks: getIndex().map(quote),
          etfs: getEtfs().map(quote),
        }}
        text={{
          ...uiStrings(copy),
          mood_word_green: mood.green.word,
          mood_word_yellow: mood.yellow.word,
          mood_word_red: mood.red.word,
        }}
      />
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}
