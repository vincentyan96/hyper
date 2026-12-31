"use client";

import { useEffect, useRef, useState } from "react";

import { type Toast, TOAST_EVENT } from "@/lib/toast";

const SHOW_MS = 4500;

// One message at a time; a new one takes the place of the last. Resting on it keeps it there.
export default function Toaster() {
  const [item, setItem] = useState<(Toast & { id: number }) | null>(null);
  const timer = useRef(0);
  const hold = () => window.clearTimeout(timer.current);
  const leave = () => {
    hold();
    timer.current = window.setTimeout(() => setItem(null), SHOW_MS);
  };
  useEffect(() => {
    const on = (e: Event) => {
      setItem((old) => ({ ...(e as CustomEvent<Toast>).detail, id: (old?.id ?? 0) + 1 }));
      leave();
    };
    window.addEventListener(TOAST_EVENT, on);
    return () => {
      window.removeEventListener(TOAST_EVENT, on);
      hold();
    };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-5 sm:bottom-8">
      {item && (
        <div key={item.id} onPointerEnter={hold} onPointerLeave={leave} onFocus={hold} onBlur={leave} className="toast glass pointer-events-auto flex min-h-12 items-center gap-4 rounded-full border px-5 text-[15px] font-medium text-ink shadow-xl">
          {item.text}
          {item.action && (
            <button
              type="button"
              className="-mr-2 min-h-11 px-2 font-semibold text-brand"
              onClick={() => {
                item.action!.run();
                setItem(null);
              }}
            >
              {item.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
