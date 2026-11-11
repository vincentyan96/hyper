// Consent for the home tracking card to read 我的持股, and the card's own manual holdings.
// Both live only in this browser; every access is wrapped because storage can be blocked.
import { type Holding, collapse } from "@/lib/portfolio/holdings";
import { CHANGE_EVENT } from "@/lib/portfolio/store";

export const CONSENT_KEY = "holdings-consent-v1";
export const MANUAL_KEY = "holdings-manual-v1";

/** granted: read 我的持股; denied: use the card's manual list; null: not asked yet */
export type Consent = "granted" | "denied" | null;

export function loadConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function saveConsent(v: Exclude<Consent, null>): void {
  try {
    localStorage.setItem(CONSENT_KEY, v);
  } catch {
    // storage blocked: the choice still applies for this visit
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function loadManual(): Holding[] {
  try {
    return collapse(JSON.parse(localStorage.getItem(MANUAL_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveManual(list: Holding[]): void {
  try {
    if (list.length) localStorage.setItem(MANUAL_KEY, JSON.stringify(list));
    else localStorage.removeItem(MANUAL_KEY);
  } catch {
    // storage blocked
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
