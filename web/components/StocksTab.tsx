"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { WatchIcon } from "@/components/Icons";
import { setWatchReturn, stockCodeOf } from "@/lib/watchlist/return";

const LONG_PRESS_MS = 450;
const MOVE_SLOP = 10;

// The bottom bar's stock tab. A tap opens the stock list; a long press raises a watchlist
// bubble above the tab, and sliding onto it and letting go opens the watchlist. From a stock
// page, switching the watchlist off afterwards comes back to that stock.
export default function StocksTab({
  href,
  path,
  watchLabel,
  className,
  children,
  ...rest
}: {
  href: string;
  path: string;
  watchLabel: string;
  className: string;
  children: React.ReactNode;
} & React.AriaAttributes) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  const bubble = useRef<HTMLSpanElement>(null);
  const gesture = useRef<{ x: number; y: number; timer: number; fired: boolean } | null>(null);

  const isOver = (x: number, y: number) => {
    const r = bubble.current?.getBoundingClientRect();
    return !!r && x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8;
  };

  const go = () => {
    setOpen(false);
    setWatchReturn(stockCodeOf(path));
    router.push("/watchlist/");
  };

  useEffect(() => {
    if (!open) return;
    const point = (e: PointerEvent | TouchEvent) =>
      "touches" in e ? (e.touches[0] ?? e.changedTouches[0]) : e;
    const move = (e: PointerEvent | TouchEvent) => {
      if (!gesture.current) return;
      if (e.cancelable) e.preventDefault();
      const p = point(e);
      setOver(isOver(p.clientX, p.clientY));
    };
    const up = (e: PointerEvent | TouchEvent) => {
      if (!gesture.current) return;
      gesture.current = null;
      const p = point(e);
      setOver(false);
      if (isOver(p.clientX, p.clientY)) go();
    };
    // finger lifted elsewhere: the bubble stays until the next tap, which may be on it
    const down = (e: PointerEvent) => {
      if (!gesture.current && !isOver(e.clientX, e.clientY)) setOpen(false);
    };
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("pointermove", move);
    document.addEventListener("touchend", up);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("touchmove", move);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("touchend", up);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointerdown", down);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cancel = () => {
    const g = gesture.current;
    if (g && !g.fired) {
      clearTimeout(g.timer);
      gesture.current = null;
    }
  };

  return (
    <span className="relative block">
      {open && (
        <span
          ref={bubble}
          role="button"
          tabIndex={-1}
          onClick={go}
          className={`absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold shadow-lg transition-colors ${over ? "bg-button text-on-button" : "bg-navy text-white"}`}
        >
          <WatchIcon size={15} />
          {watchLabel}
        </span>
      )}
      <Link
        href={href}
        {...rest}
        // a mouse drag would otherwise start the browser's own link drag and cancel the slide
        draggable={false}
        className={`${className} select-none [-webkit-touch-callout:none]`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const g = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
          g.timer = window.setTimeout(() => {
            g.fired = true;
            setOpen(true);
            navigator.vibrate?.(10);
          }, LONG_PRESS_MS);
          gesture.current = g;
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (g && !g.fired && Math.hypot(e.clientX - g.x, e.clientY - g.y) > MOVE_SLOP) cancel();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onClick={(e) => {
          // the release after a long press must not open the stock list
          if (open) e.preventDefault();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </Link>
    </span>
  );
}
