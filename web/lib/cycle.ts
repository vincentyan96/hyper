// NDC business-cycle signal colours, kept as published (readability spec article 4): never mapped
// to the site's status colours. Two-colour signals are drawn half and half like the NDC's own lights.
import type { CycleSignal } from "./types";

export const SIGNAL_FILL: Record<CycleSignal, string> = {
  紅: "#c62828",
  黃紅: "linear-gradient(90deg, #f2b600 50%, #c62828 50%)",
  綠: "#2e7d32",
  黃藍: "linear-gradient(90deg, #f2b600 50%, #1e5aa8 50%)",
  藍: "#1e5aa8",
};

export const SIGNALS: CycleSignal[] = ["紅", "黃紅", "綠", "黃藍", "藍"];
