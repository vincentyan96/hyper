"use client";

import { useCallback, useEffect, useState } from "react";

import { CUSTOM_KEY, parseItems } from "@/lib/custom/items";
import { onSettingsChange, readSetting, writeSetting } from "@/lib/settings";
import type { Stock } from "@/lib/types";

/** The items on the 客製化 page, kept in this browser; null until read. */
export function useCustom() {
  const [items, setItems] = useState<string[] | null>(null);
  useEffect(() => {
    const read = () => setItems(parseItems(readSetting(CUSTOM_KEY)));
    read();
    return onSettingsChange(read);
  }, []);
  const save = useCallback((next: string[]) => {
    setItems(next);
    writeSetting(CUSTOM_KEY, next.length ? JSON.stringify(next) : null);
  }, []);
  return { items, save };
}

const files = new Map<string, Promise<Stock>>();

/** One stock's data file, fetched once per visit. "failed" when it cannot be read. */
export function useStock(code: string | null): Stock | "failed" | null {
  const [state, setState] = useState<{ code: string; stock: Stock | "failed" } | null>(null);
  useEffect(() => {
    if (!code) return;
    let live = true;
    let file = files.get(code);
    if (!file) {
      file = fetch(`/data/${encodeURIComponent(code)}.json`).then((r) => (r.ok ? (r.json() as Promise<Stock>) : Promise.reject(new Error(String(r.status)))));
      files.set(code, file);
    }
    file
      .then((stock) => live && setState({ code, stock }))
      .catch(() => {
        files.delete(code); // try again next time
        if (live) setState({ code, stock: "failed" });
      });
    return () => {
      live = false;
    };
  }, [code]);
  return state && state.code === code ? state.stock : null;
}
