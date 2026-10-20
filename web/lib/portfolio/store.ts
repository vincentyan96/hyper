// Browser storage for the holdings list, shared by the portfolio page, the home module and the
// add buttons. Every access is wrapped: storage can be blocked, and the pages must still work.
import { type Holding, collapse } from "@/lib/portfolio/holdings";

export const STORAGE_KEY = "portfolio-v2";
/** Fired on window after a change in this tab (the storage event only reaches other tabs). */
export const CHANGE_EVENT = "hyper:holdings";

export function loadHoldings(): Holding[] {
  try {
    return collapse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"));
  } catch {
    return [];
  }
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
