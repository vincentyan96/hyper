// Holdings list built from screenshots. Pure functions, no storage access.
// Stored in localStorage "portfolio-v2" as one record per code (the home page reads the same key).

export interface Holding {
  code: string;
  /** null when added with one tap and no share count yet */
  shares: number | null;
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
}

export interface ImportRow {
  /** null when the name could not be matched to a code */
  code: string | null;
  /** our name when matched, else the name read from the screenshot */
  name: string;
  shares: number;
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
        covered: code !== null && names.has(code),
      };
    })
    .filter((r) => r.shares > 0);
}

/** Imported rows replace the shares of codes already listed; new codes are appended. */
export function mergeHoldings(
  current: readonly Holding[],
  incoming: readonly Holding[],
): Holding[] {
  const out = current.map((h) => ({ ...h }));
  for (const h of incoming) {
    if (!(h.shares !== null && h.shares > 0)) continue;
    const i = out.findIndex((x) => x.code === h.code);
    if (i >= 0) out[i].shares = h.shares;
    else out.push({ code: h.code, shares: h.shares });
  }
  return out;
}

/** Stored records (older versions kept one record per purchase) -> one holding per code. */
export function collapse(raw: unknown): Holding[] {
  if (!Array.isArray(raw)) return [];
  const out: Holding[] = [];
  for (const r of raw) {
    const x = r as { code?: unknown; shares?: unknown };
    if (typeof x.code !== "string" || !x.code) continue;
    const shares =
      typeof x.shares === "number" && x.shares > 0 ? x.shares : null;
    if (x.shares !== null && x.shares !== undefined && shares === null)
      continue;
    const h = out.find((o) => o.code === x.code);
    if (!h) out.push({ code: x.code, shares });
    else if (shares !== null) h.shares = (h.shares ?? 0) + shares;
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
