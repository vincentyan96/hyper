// Holdings list built from screenshots. Pure functions, no storage access.
// Stored in localStorage "portfolio-v2" as one record per code (the home page reads the same key).

export interface Holding {
  code: string;
  /** null when added with one tap and no share count yet */
  shares: number | null;
  /** amount actually paid for the whole holding in NT$, buy commission included; absent when unknown */
  total?: number;
  /** average cost per share without fees, kept from lists saved before `total` (2026-12-30) */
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
  /** amount paid for the whole holding when the screenshot shows it */
  total_cost?: number;
}

export interface ImportRow {
  /** null when the name could not be matched to a code */
  code: string | null;
  /** our name when matched, else the name read from the screenshot */
  name: string;
  shares: number;
  /** amount paid, fees included; null when the screenshot shows neither a total nor an average */
  total: number | null;
  /** the total was worked out from the average cost shown */
  estimated: boolean;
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
  /** adds the buy commission to shares x average cost, for screenshots without a total */
  withFee: (amount: number) => number = (a) => a,
): ImportRow[] {
  const names = new Map(known.map((k) => [k.code, k.name]));
  return items
    .map((it) => {
      const code = matchCode(it, known);
      const shares = toShares(it.quantity, it.unit);
      const shown = validTotal(it.total_cost);
      const avg = validCost(it.avg_cost);
      const worked = avg !== undefined && shares > 0 ? validTotal(withFee(avg * shares)) : undefined;
      return {
        code,
        name: (code && names.get(code)) || it.name || code || "",
        shares,
        total: shown ?? worked ?? null,
        estimated: shown === undefined && worked !== undefined,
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

/** A usable amount paid for a holding, in whole NT$, else undefined. */
export function validTotal(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= 1 && v < 1e11 ? Math.round(v) : undefined;
}

/** The cost fields to store: the amount paid when known, else the older average cost. */
function costOf(h: { total?: unknown; cost?: unknown }): Pick<Holding, "total" | "cost"> {
  const total = validTotal(h.total);
  if (total !== undefined) return { total };
  const cost = validCost(h.cost);
  return cost !== undefined ? { cost } : {};
}

/** Average cost per share to two decimals: amount paid / shares, else the older average; null when unknown. */
export function averageCost(h: Holding): number | null {
  if (h.total !== undefined) return h.shares ? Math.round((h.total / h.shares) * 100) / 100 : null;
  return h.cost ?? null;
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
    const paid = costOf(h);
    const next: Holding = { code: h.code, shares: h.shares, ...paid };
    if (i < 0) out.push(next);
    else if (Object.keys(paid).length) out[i] = next;
    else out[i].shares = h.shares;
  }
  return out;
}

/** Stored records (older versions kept one record per purchase) -> one holding per code. */
export function collapse(raw: unknown): Holding[] {
  if (!Array.isArray(raw)) return [];
  const out: Holding[] = [];
  for (const r of raw) {
    const x = r as { code?: unknown; shares?: unknown; cost?: unknown; total?: unknown };
    if (typeof x.code !== "string" || !x.code) continue;
    const shares =
      typeof x.shares === "number" && x.shares > 0 ? x.shares : null;
    if (x.shares !== null && x.shares !== undefined && shares === null)
      continue;
    const h: Holding = { code: x.code, shares, ...costOf(x) };
    const i = out.findIndex((o) => o.code === x.code);
    if (i < 0) out.push(h);
    else if (shares !== null) out[i] = add(out[i], h);
  }
  return out;
}

/** Two records of one code: shares added; the cost is known only when both sides have one. */
function add(a: Holding, b: Holding): Holding {
  if (!a.shares) return b;
  if (!b.shares) return a;
  const both = { code: a.code, shares: a.shares + b.shares };
  if (a.total === undefined && b.total === undefined) {
    if (a.cost === undefined || b.cost === undefined) return both;
    return { ...both, ...costOf({ cost: (a.cost * a.shares + b.cost * b.shares) / both.shares }) };
  }
  const paid = (h: Holding) => h.total ?? (h.cost !== undefined ? h.cost * (h.shares ?? 0) : undefined);
  const [x, y] = [paid(a), paid(b)];
  return x === undefined || y === undefined ? both : { ...both, ...costOf({ total: x + y }) };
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

/** Set or clear (null) the amount paid for a listed code; it replaces an older average cost. */
export function setTotal(current: readonly Holding[], code: string, total: number | null): Holding[] {
  return current.map((h) => (h.code === code ? { code, shares: h.shares, ...costOf({ total }) } : h));
}

/** Add a code, or replace its shares and cost when already listed. */
export function upsertHolding(current: readonly Holding[], h: Holding): Holding[] {
  const next: Holding = { code: h.code, shares: h.shares, ...costOf(h) };
  const i = current.findIndex((x) => x.code === h.code);
  return i >= 0 ? current.map((x, j) => (j === i ? next : x)) : [...current, next];
}
