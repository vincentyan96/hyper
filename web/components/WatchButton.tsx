"use client";

import { Star } from "lucide-react";
import { useEffect, useState } from "react";

import { loadWatchlist, onWatchlistChange, toggleWatch } from "@/lib/watchlist/store";

// One tap adds the stock to the watchlist; tap again to remove.
export default function WatchButton({
  code,
  text,
  className = "",
}: {
  code: string;
  text: { add: string; added: string };
  className?: string;
}) {
  const [watched, setWatched] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setWatched(loadWatchlist().includes(code));
    sync();
    return onWatchlistChange(sync);
  }, [code]);
  if (watched === null) return null;
  return (
    <button type="button" aria-pressed={watched} onClick={() => toggleWatch(code)} className={className}>
      <Star
        size={14}
        aria-hidden="true"
        fill={watched ? "currentColor" : "none"}
        className="inline-block align-[-0.15em]"
      />{" "}
      {watched ? text.added : text.add}
    </button>
  );
}
