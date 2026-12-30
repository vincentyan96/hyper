// Feature switches (Vincent 2026-12-15, B3): built-in defaults, overridden by the switches kept in
// Vercel Edge Config and served by /api/flags, so a feature can be opened or closed without a new
// deploy. Only known keys with boolean values are taken from the server.
"use client";

import { useEffect, useState } from "react";

export const FLAG_DEFAULTS = {
  /** the ETF pages; while off they show a notice (closed for the free trial, Vincent 2026-12-30) */
  etf: false,
  /** 看分析: 修改產業資訊 card sets */
  analysis_picks: true,
  /** 持股追蹤: screenshot import */
  photo_import: true,
  /** home: 今日消息 */
  home_news: true,
  /** stock page: 存股試算 */
  dca: true,
} as const;

export type Flag = keyof typeof FLAG_DEFAULTS;
export type Flags = Record<Flag, boolean>;

/** Defaults with the server's boolean values for known keys; anything else is ignored. */
export function mergeFlags(remote: unknown): Flags {
  const out: Flags = { ...FLAG_DEFAULTS };
  if (remote && typeof remote === "object")
    for (const k of Object.keys(FLAG_DEFAULTS) as Flag[]) {
      const v = (remote as Record<string, unknown>)[k];
      if (typeof v === "boolean") out[k] = v;
    }
  return out;
}

const CACHE = "hyper:flags";
let pending: Promise<Flags> | null = null;

function load(): Promise<Flags> {
  pending ??= fetch("/api/flags")
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((v: unknown) => {
      const f = mergeFlags(v);
      try {
        localStorage.setItem(CACHE, JSON.stringify(f));
      } catch {
        // storage blocked: fetched again next visit
      }
      return f;
    });
  return pending;
}

/** The switches: last visit's values at once (or the defaults), then the server's. */
export function useFlags(): Flags {
  const [flags, setFlags] = useState<Flags>(FLAG_DEFAULTS);
  useEffect(() => {
    let live = true;
    try {
      const cached = localStorage.getItem(CACHE);
      if (cached) setFlags(mergeFlags(JSON.parse(cached)));
    } catch {
      // storage blocked or malformed: defaults until the fetch returns
    }
    load().then((f) => live && setFlags(f));
    return () => {
      live = false;
    };
  }, []);
  return flags;
}
