// The 客製化 page (spec C1): which modules and single figures the reader put on it, and how they are
// laid out. An item is a path:
//   home/<module>                      a whole home module, or one part of 我的持股
//   market/<module>[/<figure>]         a whole market module, or one of its figures
//   stock/<code>/<module>[/<figure>]   the same for one stock
//   etf/<code>                         an ETF's close
// Pure functions, no storage access.

export const CUSTOM_KEY = "hyper:custom";
export const MAX_ITEMS = 10;

export type CustomItem =
  | { scope: "home"; module: string }
  | { scope: "market"; module: string; figure?: string }
  | { scope: "stock"; code: string; module: string; figure?: string }
  | { scope: "etf"; code: string };

export function parseItem(id: string): CustomItem | null {
  const [scope, a, b, ...rest] = id.split("/");
  if (!a) return null;
  if (scope === "home") return b === undefined ? { scope, module: a } : null;
  if (scope === "etf") return b === undefined ? { scope, code: a } : null;
  if (scope === "market") {
    // a figure id may hold a slash itself
    const figure = b === undefined ? undefined : [b, ...rest].join("/");
    return figure === "" ? null : { scope, module: a, ...(figure && { figure }) };
  }
  if (scope === "stock" && b) {
    const figure = rest.length ? rest.join("/") : undefined;
    return figure === "" ? null : { scope, code: a, module: b, ...(figure && { figure }) };
  }
  return null;
}

/** Saved items; anything unreadable is dropped. */
export function parseItems(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    const ids = v.filter((x): x is string => typeof x === "string" && parseItem(x) !== null);
    return [...new Set(ids)].slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

/** Tap on an item: removes it when chosen, adds it at the end when there is room. */
export function toggleItem(items: readonly string[], id: string): { items: string[]; full: boolean } {
  if (items.includes(id)) return { items: items.filter((i) => i !== id), full: false };
  if (items.length >= MAX_ITEMS) return { items: [...items], full: true };
  return { items: [...items, id], full: false };
}

/** Single figures and ETFs are half-width tiles; whole modules take the full width. */
export function isTile(id: string): boolean {
  const item = parseItem(id);
  return item !== null && (item.scope === "etf" || ("figure" in item && item.figure !== undefined));
}

/** Columns (of two) each item takes, in order. Tiles pair up; one left without a neighbour takes the
 * whole row, so no number of items leaves a hole. */
export function layout(items: readonly string[]): { id: string; span: 1 | 2 }[] {
  const out: { id: string; span: 1 | 2 }[] = [];
  let run = 0;
  items.forEach((id, i) => {
    if (!isTile(id)) {
      run = 0;
      out.push({ id, span: 2 });
      return;
    }
    run += 1;
    const last = i === items.length - 1 || !isTile(items[i + 1]);
    out.push({ id, span: last && run % 2 === 1 ? 2 : 1 });
  });
  return out;
}
