// Search over every listed company and industry group (components/SearchPanel.tsx). Pure functions.
export interface SearchDoc {
  /** code, name, logo */
  stocks: [string, string, string | null][];
  /** key, name, number of companies */
  groups: [string, string, number][];
}

/** Fired on window to open the search panel. */
export const SEARCH_EVENT = "hyper:search";

const fold = (s: string) => s.toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "");

/** 0 exact, 1 starts with, 2 contains, -1 no match */
function rank(q: string, ...fields: string[]): number {
  const ranks = fields.map(fold).map((f) => (f === q ? 0 : f.startsWith(q) ? 1 : f.includes(q) ? 2 : -1));
  const hits = ranks.filter((r) => r >= 0);
  return hits.length ? Math.min(...hits) : -1;
}

function best<T>(rows: T[], q: string, fields: (row: T) => string[], limit: number): T[] {
  return rows
    .map((row, i) => ({ row, i, r: rank(q, ...fields(row)) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.row);
}

export function search(doc: SearchDoc, query: string, limit = 8): SearchDoc {
  const q = fold(query);
  if (!q) return { stocks: [], groups: [] };
  return {
    stocks: best(doc.stocks, q, ([code, name]) => [code, name], limit),
    groups: best(doc.groups, q, ([, name]) => [name], 3),
  };
}
