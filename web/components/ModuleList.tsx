"use client";

import { useEffect, useRef, useState } from "react";

import {
  mergeOrder,
  moveTo,
  parseSaved,
  storageKey,
} from "@/lib/modules/order";

export interface ModuleItem {
  id: string;
  title: string;
  node: React.ReactNode;
}

interface Labels {
  edit: string;
  done: string;
  reset: string;
  up: string;
  down: string;
  hint: string;
}

const LONG_PRESS_MS = 300;

// Reorderable modules (spec article 3). The server HTML uses the default order; the saved
// order is applied after mount. Reordering happens in a compact list: long-press the handle
// 300 ms and drag, or use the up/down buttons (keyboard friendly).
export default function ModuleList({
  page,
  items,
  labels,
}: {
  page: string;
  items: ModuleItem[];
  labels: Labels;
}) {
  const defaults = items.map((i) => i.id);
  const [order, setOrder] = useState<string[]>(defaults);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<number>(0);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const key = storageKey(page);
  const defaultsKey = defaults.join(",");

  useEffect(() => {
    let saved: string[] | null = null;
    try {
      saved = parseSaved(localStorage.getItem(key));
    } catch {
      // storage blocked: keep the default order
    }
    setOrder(mergeOrder(saved, defaultsKey.split(",")));
  }, [key, defaultsKey]);

  const save = (next: string[]) => {
    setOrder(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // the order still applies for this visit
    }
  };

  const reset = () => {
    setOrder(defaults);
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  };

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>, i: number) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientY;
    clearTimer();
    timer.current = setTimeout(() => {
      setDragging(i);
      navigator.vibrate?.(10);
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (dragging === null) {
      if (Math.abs(e.clientY - start.current) > 8) clearTimer();
      return;
    }
    // the row whose middle the pointer has passed
    let target = dragging;
    rows.current.forEach((row, i) => {
      if (!row) return;
      const r = row.getBoundingClientRect();
      if (i < dragging && e.clientY < r.top + r.height / 2)
        target = Math.min(target, i);
      if (i > dragging && e.clientY > r.top + r.height / 2)
        target = Math.max(target, i);
    });
    if (target !== dragging) {
      setOrder(moveTo(order, dragging, target));
      setDragging(target);
    }
  };

  const onPointerEnd = () => {
    clearTimer();
    if (dragging !== null) save(order);
    setDragging(null);
  };

  const button =
    "rounded-lg border border-rule px-2.5 py-1.5 text-sm text-ink-soft hover:text-ink disabled:opacity-30";

  return (
    <div className="space-y-5 sm:space-y-6">
      {order.map((id) => (
        <div key={id} data-module={id} className="min-w-0">
          {byId.get(id)?.node}
        </div>
      ))}
      {editing ? (
        <div className="space-y-3 rounded-[1.375rem] bg-surface p-4 shadow-sm">
          <p className="text-xs text-muted">{labels.hint}</p>
          <ul className="space-y-2">
            {order.map((id, i) => (
              <li
                key={id}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                className={`flex items-center gap-2 rounded-xl border px-2 py-2 transition-shadow ${dragging === i ? "border-brand bg-brand/5 shadow-md" : "border-rule bg-paper"}`}
              >
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 cursor-grab touch-none select-none items-center justify-center text-muted"
                  onPointerDown={(e) => onPointerDown(e, i)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerEnd}
                  onPointerCancel={onPointerEnd}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                  >
                    {[3, 8, 13].map((y) => (
                      <g key={y}>
                        <circle cx="5.5" cy={y} r="1.4" />
                        <circle cx="10.5" cy={y} r="1.4" />
                      </g>
                    ))}
                  </svg>
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                  {byId.get(id)?.title}
                </span>
                <button
                  type="button"
                  className={button}
                  disabled={i === 0}
                  aria-label={`${labels.up}：${byId.get(id)?.title}`}
                  onClick={() => save(moveTo(order, i, i - 1))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={i === order.length - 1}
                  aria-label={`${labels.down}：${byId.get(id)?.title}`}
                  onClick={() => save(moveTo(order, i, i + 1))}
                >
                  ↓
                </button>
              </li>
            ))}
          </ul>
          <div className="flex justify-between gap-3">
            <button type="button" className={button} onClick={reset}>
              {labels.reset}
            </button>
            <button
              type="button"
              className="rounded-lg bg-navy px-4 py-1.5 text-sm font-medium text-white"
              onClick={() => setEditing(false)}
            >
              {labels.done}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-xs text-muted hover:text-ink"
            onClick={() => setEditing(true)}
          >
            ⇅ {labels.edit}
          </button>
        </div>
      )}
    </div>
  );
}
