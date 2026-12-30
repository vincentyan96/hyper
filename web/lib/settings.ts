// Small display choices kept in this browser. Every access is wrapped: storage can be blocked, and the
// choice then still applies for the visit.

/** Fired on window when saved choices were replaced from outside the page (cloud sync): read them again. */
export const SETTINGS_EVENT = "hyper:settings";
/** Fired on window after the reader changes a choice. */
export const SAVED_EVENT = "hyper:settings-saved";

export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Save a value, or remove it with null. */
export function writeSetting(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage blocked
  }
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export function onSettingsChange(fn: () => void): () => void {
  const events = [SETTINGS_EVENT, "storage"];
  events.forEach((e) => window.addEventListener(e, fn));
  return () => events.forEach((e) => window.removeEventListener(e, fn));
}
