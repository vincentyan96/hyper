"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import WatchSwitch from "@/components/WatchSwitch";
import { setWatchReturn } from "@/lib/watchlist/return";

// On a stock page: turn the switch on to open the watchlist; turning it off there brings the
// reader back to this stock.
export default function StockWatchSwitch({ code, label }: { code: string; label: string }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  return (
    <WatchSwitch
      on={on}
      label={label}
      onToggle={() => {
        setOn(true);
        setWatchReturn(code);
        // let the knob slide before the page changes
        window.setTimeout(() => router.push("/watchlist/"), 180);
      }}
    />
  );
}
