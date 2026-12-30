"use client";
// React hooks over the holdings kept in this browser, so every home module reads one list:
import { useEffect, useState } from "react";

import type { Holding } from "@/lib/portfolio/holdings";
import { loadDiscount } from "@/lib/portfolio/local";
import { loadHoldings, onHoldingsChange } from "@/lib/portfolio/store";

/** The holdings list; null until read from this browser. */
export function useAllHoldings(): Holding[] | null {
  const [list, setList] = useState<Holding[] | null>(null);
  useEffect(() => {
    const sync = () => setList(loadHoldings());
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
