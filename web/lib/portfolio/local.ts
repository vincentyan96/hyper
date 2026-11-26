// The home 手動輸入 card's own holdings and the commission discount shared by both tracking cards.
// Both live only in this browser; every access is wrapped because storage can be blocked.
import { validCash } from "@/lib/allocation/allocation";
import { validDiscount } from "@/lib/portfolio/fees";
import { type Holding, collapse } from "@/lib/portfolio/holdings";
import { CHANGE_EVENT } from "@/lib/portfolio/store";

export const MANUAL_KEY = "holdings-manual-v1";
export const DISCOUNT_KEY = "holdings-discount-v1";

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

/** The user's discount (0–1), or undefined when not set here. */
export function loadDiscount(): number | undefined {
  try {
    return validDiscount(Number(localStorage.getItem(DISCOUNT_KEY)));
  } catch {
    return undefined;
  }
}

export function saveDiscount(v: number): void {
  try {
    localStorage.setItem(DISCOUNT_KEY, String(v));
  } catch {
    // storage blocked: the discount still applies for this visit
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export const CASH_KEY = "alloc-cash-v1";

/** The cash amount typed under 參考持股比例 (yuan), or undefined when not set. */
export function loadCash(): number | undefined {
  try {
    const raw = localStorage.getItem(CASH_KEY);
    return raw === null ? undefined : validCash(raw);
  } catch {
    return undefined;
  }
}

export function saveCash(v: number | undefined): void {
  try {
    if (v === undefined) localStorage.removeItem(CASH_KEY);
    else localStorage.setItem(CASH_KEY, String(v));
  } catch {
    // storage blocked: the amount still applies for this visit
  }
}
