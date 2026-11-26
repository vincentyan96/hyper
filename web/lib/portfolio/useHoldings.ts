"use client";
// React hooks over the holdings kept in this browser, so every home module reads one list:
// 持股追蹤's two lists (拍照上傳 portfolio-v2 + 手動輸入) collapsed into one holding per code.
import { useEffect, useState } from "react";

import { type Holding, collapse } from "@/lib/portfolio/holdings";
import { loadDiscount, loadManual } from "@/lib/portfolio/local";
import { loadHoldings, onHoldingsChange } from "@/lib/portfolio/store";

/** Both lists merged (shares added per code); null until read from this browser. */
export function useAllHoldings(): Holding[] | null {
  const [list, setList] = useState<Holding[] | null>(null);
  useEffect(() => {
    const sync = () => setList(collapse([...loadHoldings(), ...loadManual()]));
    sync();
    return onHoldingsChange(sync);
  }, []);
  return list;
}

/** The commission discount set in 持股追蹤, or `fallback`. */
export function useDiscount(fallback: number): number {
  const [discount, setDiscount] = useState(fallback);
  useEffect(() => {
    const sync = () => setDiscount(loadDiscount() ?? fallback);
    sync();
    return onHoldingsChange(sync);
  }, [fallback]);
  return discount;
}
