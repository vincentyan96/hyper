// A short message at the foot of the screen (components/Toaster.tsx), with one optional way back.
export interface Toast {
  text: string;
  action?: { label: string; run: () => void };
}
export const TOAST_EVENT = "hyper:toast";

export function toast(t: Toast): void {
  window.dispatchEvent(new CustomEvent<Toast>(TOAST_EVENT, { detail: t }));
}
