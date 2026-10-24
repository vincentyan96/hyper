// The stock page the watchlist was opened from, so switching back returns to that stock's
// analysis instead of the stock list. Kept for this tab only (sessionStorage).

const KEY = "watch-return-v1";

export function setWatchReturn(code: string | null): void {
  try {
    if (code) sessionStorage.setItem(KEY, code);
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: switching back opens the stock list
  }
}

/** The stored stock code, cleared once read. */
export function takeWatchReturn(): string | null {
  try {
    const code = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return code;
  } catch {
    return null;
  }
}

/** Stock code of a /stock/{code}/ path, or null. */
export function stockCodeOf(path: string): string | null {
  return /^\/stock\/([^/]+)/.exec(path)?.[1] ?? null;
}
