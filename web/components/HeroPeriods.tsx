"use client";

import { useEffect, useState } from "react";

import { figureTone } from "@/components/FigureCell";
import { readSetting, onSettingsChange, writeSetting } from "@/lib/settings";

const KEY = "hyper:hero-periods";

export interface HeroPeriod {
  id: string;
  label: string;
  value: string;
  sign: number;
}

/** The two saved periods, or the first and last (近 3 個月 and 今年以來). */
export function parsePeriods(raw: string | null, ids: string[]): [string, string] {
  const [a, b] = (raw ?? "").split(",");
  return a !== b && ids.includes(a) && ids.includes(b) ? [a, b] : [ids[0], ids[ids.length - 1]];
}

// Two of the three look-back periods under the index (spec M11). Tapping one swaps in the period
// that is not shown; the choice is kept in this browser.
export default function HeroPeriods({ periods, change }: { periods: HeroPeriod[]; change: string }) {
  const ids = periods.map((p) => p.id);
  const all = ids.join(",");
  const [pair, setPair] = useState<string[]>(() => (ids.length ? parsePeriods(null, ids) : []));
  useEffect(() => {
    const read = () => setPair(parsePeriods(readSetting(KEY), all.split(",")));
    read();
    return onSettingsChange(read);
  }, [all]);
  const other = periods.find((p) => !pair.includes(p.id));
  return (
    <>
      {[...new Set(pair)].map((id, i) => {
        const p = periods.find((x) => x.id === id);
        if (!p) return null;
        return (
          <div key={i} className="min-w-0 flex-1 px-2.5 first:pl-0">
            <button
              type="button"
              disabled={!other}
              aria-label={other && change.replace("{from}", p.label).replace("{to}", other.label)}
              onClick={() => {
                if (!other) return;
                const next = pair.map((x) => (x === id ? other.id : x));
                setPair(next);
                writeSetting(KEY, next.join(","));
              }}
              className="flex min-h-11 w-full flex-col items-start text-left"
            >
              <span className="flex items-center gap-0.5 text-xs text-muted">
                <span className="truncate">{p.label}</span>
                <svg aria-hidden="true" width="7" height="12" viewBox="0 0 8 14" className="shrink-0">
                  <path d="M1 5l3-3 3 3M1 9l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={`block max-w-full truncate text-[15px] font-semibold tracking-tight tabular-nums sm:text-[17px] ${figureTone(p.sign)}`}>{p.value}</span>
            </button>
          </div>
        );
      })}
    </>
  );
}
