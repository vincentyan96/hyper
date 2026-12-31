"use client";

import { Star } from "lucide-react";
import { useEffect, useState } from "react";

import { toast } from "@/lib/toast";
import { loadWatchlist, onWatchlistChange, toggleWatch } from "@/lib/watchlist/store";

// One tap adds the stock to the watchlist; tap again to remove.
export default function WatchButton({
  code,
  text,
  className = "",
}: {
  code: string;
  text: { add: string; added: string; on: string; off: string; undo: string };
  className?: string;
}) {
  const [watched, setWatched] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setWatched(loadWatchlist().includes(code));
    sync();
    return onWatchlistChange(sync);
  }, [code]);
  if (watched === null) return null;
  const toggle = () => {
    toggleWatch(code);
    toast({ text: watched ? text.off : text.on, action: { label: text.undo, run: () => toggleWatch(code) } });
  };
  return (
    <button type="button" aria-pressed={watched} onClick={toggle} className={className}>
      <Star
        size={14}
        aria-hidden="true"
        fill={watched ? "currentColor" : "none"}
        key={String(watched)}
        className="pop-in inline-block align-[-0.15em]"
      />{" "}
      {watched ? text.added : text.add}
    </button>
  );
}
