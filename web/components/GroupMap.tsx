"use client";

import Link from "next/link";
import { useState } from "react";

import StarNote from "@/components/StarNote";
import { formatOneDecimal } from "@/lib/format";
import type { GroupTile } from "@/lib/types";

export interface GroupMapText {
  title: string;
  note: string;
  times: string;
  /** the tiles' data note, the same for every tile, and the disclaimer (behind the ★) */
  tile_note: string;
  disclaimer: string;
  filter_label: string;
  all: string;
  more: string;
  less: string;
  about: string;
  kinds: Record<GroupTile["kind"], string>;
}

// tiles shown before "show all"
const FIRST_TILES = 12;
// the one filter besides 全部; official industries are in 全部, and tag groups (傳產轉型 AI, KY 股)
// stay in the data for the pipeline and the stock pages but are not shown as tiles here
const KINDS: GroupTile["kind"][] = ["ai"];

// One tile per group, ordered by average P/E from high to low as built: name, the average and how
// many members it counts. A filter narrows to the AI groups; each tile opens the group's member list.
export default function GroupMap({ groups, text }: { groups: GroupTile[]; text: GroupMapText }) {
  const [kind, setKind] = useState<GroupTile["kind"] | null>(null);
  const [all, setAll] = useState(false);
  const visible = groups.filter((g) => g.kind !== "tag");
  const list = kind ? visible.filter((g) => g.kind === kind) : visible;
  const shown = all ? list : list.slice(0, FIRST_TILES);
  const chip = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs ${active ? "bg-ink font-semibold text-surface" : "bg-paper text-ink-soft hover:text-ink"}`;
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1 text-sm font-semibold text-ink">
        {text.title.replace("{count}", String(visible.length))}
        <StarNote label={text.about}>
          <span className="block">{text.note}</span>
          <span className="block">{text.tile_note}</span>
          <span className="block">{text.disclaimer}</span>
        </StarNote>
      </h3>
      <div role="radiogroup" aria-label={text.filter_label} className="flex flex-wrap gap-1.5">
        <button type="button" role="radio" aria-checked={kind === null} onClick={() => setKind(null)} className={chip(kind === null)}>
          {text.all}
        </button>
        {KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
            {text.kinds[k]}
          </button>
        ))}
      </div>
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {shown.map((g) => (
          <li key={g.key}>
            <Link
              href={`/industry/${g.key}/`}
              // the browser's back button then returns to this map, not the market page's first tab
              onClick={() => window.history.replaceState(window.history.state, "", "#industry-map")}
              title={g.name}
              className={`flex h-full min-w-0 flex-col rounded-lg px-2 py-1.5 ring-1 ring-inset transition-colors hover:ring-brand ${g.kind === "ai" ? "bg-brand/[0.04] ring-brand/20" : "bg-paper ring-rule"}`}
            >
              <span className="truncate text-xs font-medium text-ink-soft">{g.name}</span>
              {g.avg_pe !== null && (
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatOneDecimal(g.avg_pe)}
                  <span className="ml-0.5 text-xs font-normal text-muted">{text.times}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
      {list.length > FIRST_TILES && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="w-full rounded-xl bg-paper py-2.5 text-sm font-medium text-brand hover:bg-brand/10"
        >
          {all ? text.less : text.more.replace("{count}", String(list.length))}
        </button>
      )}
    </div>
  );
}
