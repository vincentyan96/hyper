"use client";

import Link from "next/link";
import { useState } from "react";

import GroupRanking, { type GroupRankingText } from "@/components/GroupRanking";
import type { RankedRow } from "@/lib/industry/groups";

export interface PeerOption {
  key: string;
  name: string;
  count: number;
  rows: RankedRow[];
}

// The stock page's peer comparison: the industry page's five metrics and combined order for the
// stock's primary group, with a switch to its other groups (if any). The stock itself is outlined.
export default function GroupPeers({
  options,
  self,
  limit,
  text,
}: {
  options: PeerOption[];
  self: string;
  limit: number;
  text: GroupRankingText & { switch_label: string; primary: string; open_group: string; show_group: string };
}) {
  const [i, setI] = useState(0);
  const g = options[i];
  return (
    <div className="space-y-3">
      {options.length > 1 && (
        <div role="radiogroup" aria-label={text.switch_label} className="flex flex-wrap gap-2">
          {options.map((o, j) => (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={j === i}
              onClick={() => setI(j)}
              className={`rounded-full border px-3 py-1 text-xs ${j === i ? "border-brand bg-brand/10 font-semibold text-brand" : "border-rule text-ink-soft hover:text-ink"}`}
            >
              {o.name}
              {j === 0 && <span className="ml-1 text-muted">（{text.primary}）</span>}
            </button>
          ))}
        </div>
      )}
      <GroupRanking key={g.key} rows={g.rows} self={self} limit={limit} text={text} partial />
      {/* the whole group is on its own page */}
      <Link href={`/industry/${g.key}/`} aria-label={text.open_group.replace("{name}", g.name)} className="block w-full rounded-xl bg-paper py-2.5 text-center text-sm font-medium text-brand hover:bg-brand/10">
        {text.show_group.replace("{count}", g.count.toLocaleString("zh-TW"))}
      </Link>
    </div>
  );
}
