import Link from "next/link";

import { formatOneDecimal } from "@/lib/format";
import type { GroupTile } from "@/lib/types";

export interface GroupMapText {
  title: string;
  note: string;
  avg_pe: string;
  no_pe: string;
  sample: string;
  kinds: Record<GroupTile["kind"], string>;
}

// One tile per group (official industries, AI groups and tags), ordered by average P/E from
// high to low as built; each opens the group's member list.
export default function GroupMap({ groups, text }: { groups: GroupTile[]; text: GroupMapText }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">{text.title.replace("{count}", String(groups.length))}</h3>
      <p className="text-xs leading-relaxed text-muted">{text.note}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {groups.map((g) => (
          <li key={g.key}>
            <Link
              href={`/industry/${g.key}/`}
              className="block h-full rounded-xl bg-paper p-3 ring-1 ring-inset ring-rule hover:ring-brand"
            >
              <span className="block text-[11px] text-muted">{text.kinds[g.kind]}</span>
              <span className="block truncate text-sm font-semibold text-ink">{g.name}</span>
              <span className="mt-0.5 block text-[15px] font-semibold tabular-nums text-ink">
                {g.avg_pe !== null ? text.avg_pe.replace("{pe}", formatOneDecimal(g.avg_pe)) : text.no_pe}
              </span>
              <span className="block text-xs text-muted">
                {text.sample.replace("{used}", String(g.pe_count)).replace("{total}", String(g.count))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
