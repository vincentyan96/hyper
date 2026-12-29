import type { Metadata } from "next";

import AccountCard from "@/components/AccountCard";
import GlassCard from "@/components/GlassCard";
import { getCopy, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "custom_title") };

// Placeholder for the 客製化 tab; the spec is still to be confirmed.
export default function CustomPage() {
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
        }}
      />
      <GlassCard>
        <p className="text-ink-soft">{t(copy, "custom_placeholder")}</p>
      </GlassCard>
    </article>
  );
}
