// Browser storage for the watchlist (stock codes only), shared by the star buttons and the
// stock list. Every access is wrapped: storage can be blocked, and the pages must still work.

export const STORAGE_KEY = "watchlist-v1";
/** Fired on window after a change in this tab (the storage event only reaches other tabs). */
export const CHANGE_EVENT = "hyper:watchlist";

export function loadWatchlist(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c): c is string => typeof c === "string") : [];
  } catch {
    return [];
  }
}

export function toggleWatch(code: string): void {
  const list = loadWatchlist();
  const next = list.includes(code) ? list.filter((c) => c !== code) : [...list, code];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the change still applies for this visit
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Call `fn` whenever the list may have changed (this tab, other tabs, returning to the tab). */
export function onWatchlistChange(fn: () => void): () => void {
  const events = [CHANGE_EVENT, "storage", "focus"];
  events.forEach((e) => window.addEventListener(e, fn));
  return () => events.forEach((e) => window.removeEventListener(e, fn));
}
