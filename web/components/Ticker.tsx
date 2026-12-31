"use client";

import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { useState } from "react";

export interface TickerItem {
  name: string;
  value: string;
  change: string;
  sign: number;
}

const tone = (v: number) => (v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat");

// Closing levels of the indices, running by like the board on a trading floor. It waits under the
// pointer, can be stopped, and with reduced motion is a plain strip to swipe.
export default function Ticker({ items, text }: { items: TickerItem[]; text: { label: string; pause: string; play: string } }) {
  const [paused, setPaused] = useState(false);
  const row = (copy: boolean) => (
    <ul aria-hidden={copy || undefined} className="ticker-row">
      {items.map((x) => (
        <li key={x.name} className="flex items-baseline gap-2 whitespace-nowrap text-[13px] tabular-nums">
          <span className="text-muted">{x.name}</span>
          <span className="font-semibold text-ink">{x.value}</span>
          <span className={`font-medium ${tone(x.sign)}`}>{x.change}</span>
        </li>
      ))}
    </ul>
  );
  const Icon = paused ? Play : Pause;
  return (
    <div className="flex items-center gap-1">
      <Link href="/market/" aria-label={text.label} className="ticker min-w-0 flex-1 py-2" data-paused={paused || undefined}>
        {row(false)}
        {row(true)}
      </Link>
      <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? text.play : text.pause} className="ticker-stop flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink">
        <Icon size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
