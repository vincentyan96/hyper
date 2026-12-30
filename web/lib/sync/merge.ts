// What a signed-in reader keeps in the cloud, and how this device and the cloud are put together
// (spec B6). Values are the localStorage strings as they are. Pure functions, no storage or network.
import { collapse } from "@/lib/portfolio/holdings";
import { STORAGE_KEY as HOLDINGS_KEY } from "@/lib/portfolio/store";
import { STORAGE_KEY as WATCHLIST_KEY } from "@/lib/watchlist/store";

export type Saved = Record<string, string>;

// the theme belongs to the device, the switches to the site
const NOT_SYNCED = new Set(["hyper:theme", "hyper:flags"]);
/** Holdings and their fee discount, the watchlist, and every choice about what the pages show. */
export function isSynced(key: string): boolean {
  return key === HOLDINGS_KEY || key === WATCHLIST_KEY || key === "holdings-discount-v1" || (key.startsWith("hyper:") && !NOT_SYNCED.has(key));
}

/** The synced strings of a cloud document; anything else in it is ignored. */
export function readCloud(data: unknown): Saved {
  if (!data || typeof data !== "object") return {};
  return Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => isSynced(e[0]) && typeof e[1] === "string"));
}

function list(raw: string | undefined): unknown[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** First sign-in on a device that already holds something: nothing from either side is lost. A stock
 * held on both keeps the cloud's shares and cost, so the same holding is never counted twice. */
function union(local: Saved, cloud: Saved): Saved {
  const out: Saved = { ...local, ...cloud };
  if (local[WATCHLIST_KEY] && cloud[WATCHLIST_KEY])
    out[WATCHLIST_KEY] = JSON.stringify([...new Set([...list(cloud[WATCHLIST_KEY]), ...list(local[WATCHLIST_KEY])])]);
  if (local[HOLDINGS_KEY] && cloud[HOLDINGS_KEY]) {
    const kept = collapse(list(cloud[HOLDINGS_KEY]));
    const codes = new Set(kept.map((h) => h.code));
    out[HOLDINGS_KEY] = JSON.stringify([...kept, ...collapse(list(local[HOLDINGS_KEY])).filter((h) => !codes.has(h.code))]);
  }
  return out;
}

/** What this device should hold after reading the cloud.
 * `base` is what the two agreed on last time: null on the first sign-in here. A key changed on this
 * device since then keeps this device's value; every other key takes the cloud's. */
export function merge(local: Saved, base: Saved | null, cloud: Saved): Saved {
  if (!base) return union(local, cloud);
  const out: Saved = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(base), ...Object.keys(cloud)])) {
    const value = local[key] !== base[key] ? local[key] : cloud[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Keys that differ, with the new value, or null for a key that is gone. */
export function changes(from: Saved, to: Saved): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) if (from[key] !== to[key]) out[key] = to[key] ?? null;
  return out;
}
