"use client";

import { useEffect, useState } from "react";

import {
  type Delay,
  type DelayKey,
  type SiteStatus,
  delays,
} from "@/lib/status/delay";

// "Data update delayed" (spec 7.3): the pages always show the last successful update; when a
// scheduled update is overdue this line says so. Checked against the viewer's clock, so it
// also appears when the update machine is off and nothing was deployed.
export default function DelayNotice({
  status,
  text,
}: {
  status: SiteStatus;
  text: { title: string; note: string; items: Record<DelayKey, string> };
}) {
  const [late, setLate] = useState<Delay[]>([]);
  useEffect(() => {
    const check = () => setLate(delays(new Date(), status));
    check();
    const id = setInterval(check, 5 * 60_000);
    return () => clearInterval(id);
  }, [status]);
  if (late.length === 0) return null;
  const fmt = (s: string | null) =>
    s
      ? `${s.slice(5, 10).replace("-", "/")}${s.length > 10 ? ` ${s.slice(11, 16)}` : ""}`
      : "—";
  return (
    <div role="status" className="mx-auto max-w-3xl px-4 pt-4 sm:px-6">
      <p className="flex gap-2 rounded-xl border border-rule bg-surface px-3 py-2 text-xs leading-relaxed text-ink-soft shadow-sm">
        <span
          aria-hidden="true"
          className="mt-px flex size-4 shrink-0 items-center justify-center rounded-full border border-muted text-[10px] font-bold text-muted"
        >
          !
        </span>
        <span>
          <span className="font-semibold text-ink">{text.title}</span>
          {"："}
          {late
            .map((d) => text.items[d.key].replace("{date}", fmt(d.shown)))
            .join("、")}
          {"。"}
          {text.note}
        </span>
      </p>
    </div>
  );
}
