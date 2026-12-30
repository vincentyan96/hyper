"use client";

import { useCallback, useEffect, useState } from "react";

import { parsePicks, picksKey } from "@/lib/metrics/picks";
import { onSettingsChange, readSetting, writeSetting } from "@/lib/settings";

/** The figures picked for one module, kept in this browser. */
export function usePicks(module: string, defaults: string[]) {
  const [picks, setPicks] = useState<string[]>(defaults);
  const key = picksKey(module);
  const fallback = defaults.join("|");
  useEffect(() => {
    const read = () => setPicks(parsePicks(readSetting(key)) ?? fallback.split("|").filter(Boolean));
    read();
    return onSettingsChange(read);
  }, [key, fallback]);
  const save = useCallback(
    (next: string[]) => {
      setPicks(next);
      // nothing picked goes back to the default figures on the next visit
      writeSetting(key, next.length && next.join("|") !== fallback ? JSON.stringify(next) : null);
    },
    [key, fallback],
  );
  return { picks, save };
}
