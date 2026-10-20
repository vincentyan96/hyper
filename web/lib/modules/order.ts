// Module order kept per page in localStorage (spec article 3). Pure functions, no storage access.

/** Saved order merged with the current defaults: unknown ids are dropped, and a module added
 * since the order was saved is placed right after the module it follows by default. */
export function mergeOrder(saved: readonly string[] | null, defaults: readonly string[]): string[] {
  if (!saved) return [...defaults];
  const known = new Set(defaults);
  const out = [...new Set(saved.filter((id) => known.has(id)))];
  defaults.forEach((id, i) => {
    if (out.includes(id)) return;
    const before = defaults.slice(0, i).reverse().find((d) => out.includes(d));
    out.splice(before === undefined ? 0 : out.indexOf(before) + 1, 0, id);
  });
  return out;
}

/** The order with the module at `from` moved to `to` (indices are clamped). */
export function moveTo(order: readonly string[], from: number, to: number): string[] {
  const out = [...order];
  const target = Math.max(0, Math.min(out.length - 1, to));
  if (from < 0 || from >= out.length || from === target) return out;
  const [id] = out.splice(from, 1);
  out.splice(target, 0, id);
  return out;
}

export function storageKey(page: string): string {
  return `hyper:module-order:${page}`;
}

/** Parse a stored value; anything that is not a list of strings counts as nothing saved. */
export function parseSaved(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) && v.every((x) => typeof x === "string") ? v : null;
  } catch {
    return null;
  }
}
