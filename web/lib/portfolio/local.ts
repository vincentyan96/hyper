// The commission discount of 持股追蹤, kept in this browser; every access is wrapped because storage
// can be blocked.
import { validDiscount } from "@/lib/portfolio/fees";
import { CHANGE_EVENT } from "@/lib/portfolio/store";

export const DISCOUNT_KEY = "holdings-discount-v1";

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
