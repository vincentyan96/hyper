"use client";

import { Check, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { addCode, removeCode } from "@/lib/portfolio/holdings";
import {
  loadHoldings,
  onHoldingsChange,
  saveHoldings,
} from "@/lib/portfolio/store";

// One tap adds the stock or ETF to "my holdings" (no share count needed); tap again to remove.
export default function AddToPortfolio({
  code,
  text,
  className = "",
}: {
  code: string;
  text: { add: string; added: string };
  className?: string;
}) {
  const [held, setHeld] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setHeld(loadHoldings().some((h) => h.code === code));
    sync();
    return onHoldingsChange(sync);
  }, [code]);
  if (held === null) return null;
  return (
    <button
      type="button"
      aria-pressed={held}
      onClick={() => {
        const list = loadHoldings();
        saveHoldings(held ? removeCode(list, code) : addCode(list, code));
      }}
      className={className}
    >
      {held ? (
        <>
          <Check size={14} aria-hidden="true" className="inline-block align-[-0.15em]" /> {text.added}
        </>
      ) : (
        <>
          <Plus size={14} aria-hidden="true" className="inline-block align-[-0.15em]" /> {text.add}
        </>
      )}
    </button>
  );
}
