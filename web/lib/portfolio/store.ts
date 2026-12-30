// Browser storage for the holdings list, shared by the portfolio page, the home module and the
// add buttons. Every access is wrapped: storage can be blocked, and the pages must still work.
import { type Holding, collapse } from "@/lib/portfolio/holdings";

export const STORAGE_KEY = "portfolio-v2";
/** Fired on window after a change in this tab (the storage event only reaches other tabs). */
export const CHANGE_EVENT = "hyper:holdings";

/** The former 手動輸入 list (until 2026-12-30), merged into the one list the first time it is read.
 * A code on both was always shown as the sum of the two, so the shares are added. */
export const OLD_MANUAL_KEY = "holdings-manual-v1";

function readList(key: string): Holding[] {
  try {
    return collapse(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch {
    return [];
  }
}

export function loadHoldings(): Holding[] {
  const list = readList(STORAGE_KEY);
  const manual = readList(OLD_MANUAL_KEY);
  if (!manual.length) return list;
  const merged = collapse([...list, ...manual]);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    // only once the merged list is saved, so nothing is lost when storage is full or blocked
    localStorage.removeItem(OLD_MANUAL_KEY);
  } catch {
    // merged again on the next read
  }
  return merged;
}

export function saveHoldings(list: Holding[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // storage blocked: the change still applies for this visit
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Call `fn` whenever the list may have changed (this tab, other tabs, returning to the tab). */
export function onHoldingsChange(fn: () => void): () => void {
  const events = [CHANGE_EVENT, "storage", "focus"];
  events.forEach((e) => window.addEventListener(e, fn));
  return () => events.forEach((e) => window.removeEventListener(e, fn));
}
