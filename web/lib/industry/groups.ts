import type { GroupsDoc, GroupTile } from "@/lib/types";

export interface GroupRow {
  code: string;
  name: string;
  eps: number | null;
  pe: number | null;
  gross_margin: number | null;
  covered: boolean;
}

export function groupRows(doc: GroupsDoc, group: GroupTile): GroupRow[] {
  return group.members.map((code) => {
    const s = doc.stocks[code];
    return { code, name: s.name, eps: s.eps, pe: s.pe, gross_margin: s.gross_margin, covered: s.covered };
  });
}

/** The largest `limit` members by market value, always including `code` itself. */
export function peerRows(doc: GroupsDoc, group: GroupTile, code: string, limit: number): GroupRow[] {
  const rows = groupRows(doc, group);
  const top = rows.slice(0, limit);
  if (top.some((r) => r.code === code)) return top;
  return [...rows.slice(0, limit - 1), ...rows.filter((r) => r.code === code)];
}

/** The groups of one stock, primary first, that have at least one other member. */
export function stockGroups(doc: GroupsDoc, code: string): GroupTile[] {
  const byKey = new Map(doc.groups.map((g) => [g.key, g]));
  return (doc.stocks[code]?.groups ?? [])
    .map((k) => byKey.get(k))
    .filter((g): g is GroupTile => g !== undefined && g.count > 1);
}
