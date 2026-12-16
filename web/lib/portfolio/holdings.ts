// Holdings list built from screenshots. Pure functions, no storage access.
// Stored in localStorage "portfolio-v2" as one record per code (the home page reads the same key).

export interface Holding {
  code: string;
  /** null when added with one tap and no share count yet */
  shares: number | null;
  /** average cost per share in NT$, set by the user or read from a screenshot; absent when unknown */
  cost?: number;
}

export interface KnownSecurity {
  code: string;
  name: string;
}

export interface RecognizedItem {
  code: string;
  name: string;
  quantity: number;
  unit: "股" | "張";
  /** average cost per share when the screenshot shows one */
  avg_cost?: number;
}

export interface ImportRow {
  /** null when the name could not be matched to a code */
  code: string | null;
  /** our name when matched, else the name read from the screenshot */
  name: string;
  shares: number;
  /** average cost per share; null when not shown */
  cost: number | null;
  /** the code is one this site covers */
  covered: boolean;
}

export function toShares(quantity: number, unit: "股" | "張"): number {
  return Math.round(unit === "張" ? quantity * 1000 : quantity);
}

const norm = (s: string) =>
  s
    .replace(/[\s*＊\-－()（）]/g, "")
    .replace(/KY$/i, "")
    .toUpperCase();

/** Code for a recognized row: the code read from the screenshot, else a unique name match. */
export function matchCode(
  item: Pick<RecognizedItem, "code" | "name">,
  known: readonly KnownSecurity[],
): string | null {
  if (item.code) return item.code.toUpperCase();
  const n = norm(item.name);
  if (!n) return null;
  const exact = known.filter((k) => norm(k.name) === n);
  if (exact.length === 1) return exact[0].code;
  // broker apps shorten long names: one known name starting with the shown one (or the reverse)
  const prefix = known.filter(
    (k) => norm(k.name).startsWith(n) || n.startsWith(norm(k.name)),
  );
  return prefix.length === 1 ? prefix[0].code : null;
}

export function toRows(
  items: readonly RecognizedItem[],
  known: readonly KnownSecurity[],
): ImportRow[] {
  const names = new Map(known.map((k) => [k.code, k.name]));
  return items
    .map((it) => {
      const code = matchCode(it, known);
      return {
        code,
        name: (code && names.get(code)) || it.name || code || "",
        shares: toShares(it.quantity, it.unit),
        cost: validCost(it.avg_cost) ?? null,
        covered: code !== null && names.has(code),
      };
    })
    .filter((r) => r.shares > 0);
}

/** A usable per-share cost, else undefined. */
export function validCost(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e7
    ? Math.round(v * 10000) / 10000
    : undefined;
}

/** Imported rows replace the shares (and the cost, when given) of codes already listed; new codes are appended. */
export function mergeHoldings(
  current: readonly Holding[],
  incoming: readonly Holding[],
): Holding[] {
  const out = current.map((h) => ({ ...h }));
  for (const h of incoming) {
    if (!(h.shares !== null && h.shares > 0)) continue;
    const i = out.findIndex((x) => x.code === h.code);
    const cost = validCost(h.cost);
    if (i >= 0) {
      out[i].shares = h.shares;
      if (cost !== undefined) out[i].cost = cost;
    } else out.push({ code: h.code, shares: h.shares, ...(cost !== undefined && { cost }) });
  }
  return out;
}

/** Stored records (older versions kept one record per purchase) -> one holding per code. */
export function collapse(raw: unknown): Holding[] {
  if (!Array.isArray(raw)) return [];
  const out: Holding[] = [];
  for (const r of raw) {
    const x = r as { code?: unknown; shares?: unknown; cost?: unknown };
    if (typeof x.code !== "string" || !x.code) continue;
    const shares =
      typeof x.shares === "number" && x.shares > 0 ? x.shares : null;
    if (x.shares !== null && x.shares !== undefined && shares === null)
      continue;
    const cost = validCost(x.cost);
    const h = out.find((o) => o.code === x.code);
    if (!h) out.push({ code: x.code, shares, ...(cost !== undefined && { cost }) });
    else if (shares !== null) {
      // older per-purchase records: share-weighted average cost, unknown if either side lacks one
      const merged = !h.shares
        ? cost
        : cost !== undefined && h.cost !== undefined
          ? validCost((h.cost * h.shares + cost * shares) / (h.shares + shares))
          : undefined;
      h.shares = (h.shares ?? 0) + shares;
      if (merged !== undefined) h.cost = merged;
      else delete h.cost;
    }
  }
  return out;
}

/** Add a code with no share count; a listed code is left as it is. */
export function addCode(current: readonly Holding[], code: string): Holding[] {
  return current.some((h) => h.code === code)
    ? [...current]
    : [...current, { code, shares: null }];
}

export function removeCode(
  current: readonly Holding[],
  code: string,
): Holding[] {
  return current.filter((h) => h.code !== code);
}

/** Set or clear (null) the share count of a listed code. */
export function setShares(
  current: readonly Holding[],
  code: string,
  shares: number | null,
): Holding[] {
  return current.map((h) =>
    h.code === code
      ? {
          ...h,
          shares: shares !== null && shares > 0 ? Math.round(shares) : null,
        }
      : h,
  );
}

/** Set or clear (null) the average cost per share of a listed code. */
export function setCost(
  current: readonly Holding[],
  code: string,
  cost: number | null,
): Holding[] {
  return current.map((h) => {
    if (h.code !== code) return h;
    const next: Holding = { code: h.code, shares: h.shares };
    const c = validCost(cost);
    if (c !== undefined) next.cost = c;
    return next;
  });
}

/** Add a code, or replace its shares and cost when already listed (manual entry on the home page). */
export function upsertHolding(
  current: readonly Holding[],
  h: Holding,
): Holding[] {
  const cost = validCost(h.cost);
  const next: Holding = { code: h.code, shares: h.shares, ...(cost !== undefined && { cost }) };
  const i = current.findIndex((x) => x.code === h.code);
  return i >= 0
    ? current.map((x, j) => (j === i ? next : x))
    : [...current, next];
}

/** The two stored lists the home tracker sums: 我的持股 (screenshots, one-tap adds) and 手動輸入. */
export interface HoldingLists {
  photo: Holding[];
  manual: Holding[];
}

/** Drop a code from both lists. */
export function removeHeld(lists: HoldingLists, code: string): HoldingLists {
  return { photo: removeCode(lists.photo, code), manual: removeCode(lists.manual, code) };
}

/**
 * Set the total share count of a held code (管理持股). The tracker shows a code held in both lists
 * once, so the edit sets that total: a code in one list is changed there; a code in both is kept in
 * 我的持股 with the new count and the share-weighted average cost, and dropped from 手動輸入.
 * A count that is not a positive whole number removes the code (the caller confirms first).
 */
export function setHeldShares(lists: HoldingLists, code: string, shares: number): HoldingLists {
  if (!(Number.isInteger(shares) && shares > 0)) return removeHeld(lists, code);
  const inPhoto = lists.photo.some((h) => h.code === code);
  const inManual = lists.manual.some((h) => h.code === code);
  if (inPhoto && inManual) {
    const cost = collapse([...lists.photo, ...lists.manual]).find((h) => h.code === code)?.cost;
    return {
      photo: upsertHolding(lists.photo, { code, shares, ...(cost !== undefined && { cost }) }),
      manual: removeCode(lists.manual, code),
    };
  }
  if (inManual) return { ...lists, manual: setShares(lists.manual, code, shares) };
  if (inPhoto) return { ...lists, photo: setShares(lists.photo, code, shares) };
  return { ...lists, manual: [...lists.manual, { code, shares }] };
}

/**
 * Set or clear (null) the average cost per share of a held code (管理持股). Like setHeldShares, a
 * code in both lists is merged into 我的持股 with the total shares and the new cost.
 */
export function setHeldCost(lists: HoldingLists, code: string, cost: number | null): HoldingLists {
  const inPhoto = lists.photo.some((h) => h.code === code);
  const inManual = lists.manual.some((h) => h.code === code);
  if (inPhoto && inManual) {
    const shares = collapse([...lists.photo, ...lists.manual]).find((h) => h.code === code)?.shares ?? null;
    return {
      photo: setCost(upsertHolding(lists.photo, { code, shares }), code, cost),
      manual: removeCode(lists.manual, code),
    };
  }
  if (inManual) return { ...lists, manual: setCost(lists.manual, code, cost) };
  if (inPhoto) return { ...lists, photo: setCost(lists.photo, code, cost) };
  return lists;
}
