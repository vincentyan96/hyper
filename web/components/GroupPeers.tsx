"use client";

import Link from "next/link";
import { useState } from "react";

import GroupTable, { type GroupTableText } from "@/components/GroupTable";
import type { GroupRow } from "@/lib/industry/groups";

export interface PeerOption {
  key: string;
  name: string;
  count: number;
  rows: GroupRow[];
}

// Peer table of the stock's primary group, with a switch to its other groups (if any).
export default function GroupPeers({
  options,
  self,
  text,
}: {
  options: PeerOption[];
  self: string;
  text: GroupTableText & { switch_label: string; primary: string; show_all: string };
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
      <GroupTable rows={g.rows} text={text} self={self} />
      {g.count > g.rows.length && (
        <p className="text-sm">
          <Link href={`/industry/${g.key}/`} className="text-brand hover:underline">
            {text.show_all.replace("{count}", g.count.toLocaleString("zh-TW"))}
          </Link>
        </p>
      )}
    </div>
  );
}
