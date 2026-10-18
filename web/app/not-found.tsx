import Link from "next/link";

import { getCopy, t } from "@/lib/data";

export default function NotFound() {
  const copy = getCopy();
  return (
    <div className="space-y-4 pt-8 text-center">
      <h1 className="text-2xl font-bold text-gray-900">{t(copy, "not_found_title")}</h1>
      <p className="text-gray-700">{t(copy, "not_found_body")}</p>
      <Link href="/" className="inline-block rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">
        {t(copy, "home_link")}
      </Link>
    </div>
  );
}
