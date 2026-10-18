import Link from "next/link";

import { getCopy, t } from "@/lib/data";

export default function NotFound() {
  const copy = getCopy();
  return (
    <div className="space-y-3 pt-6">
      <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "not_found_title")}</h1>
      <p className="text-ink-soft">{t(copy, "not_found_body")}</p>
      <Link href="/" className="inline-block border-b border-ink pb-0.5 text-sm text-ink">
        ← {t(copy, "home_link")}
      </Link>
    </div>
  );
}
