"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import {
  THEME_PREFS,
  type ThemePref,
  applyTheme,
  loadThemePref,
  saveThemePref,
  switchTheme,
  systemDark,
} from "@/lib/colorScheme";

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

// Header button cycling 跟隨系統 → 淺色 → 深色. The theme itself is set before paint by the
// script in layout.tsx; this only changes and remembers the choice.
export default function ThemeToggle({
  labels,
}: {
  labels: { toggle: string } & Record<ThemePref, string>;
}) {
  const [pref, setPref] = useState<ThemePref | null>(null);

  useEffect(() => {
    const p = loadThemePref();
    setPref(p);
    applyTheme(p);
  }, []);

  // while following the system, switch along with it
  useEffect(() => {
    if (pref !== "system") return;
    const mq = systemDark();
    const onChange = () => switchTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const current = pref ?? "system";
  const Icon = ICONS[current];
  return (
    <button
      type="button"
      onClick={() => {
        const next =
          THEME_PREFS[(THEME_PREFS.indexOf(current) + 1) % THEME_PREFS.length];
        setPref(next);
        saveThemePref(next);
        switchTheme(next);
      }}
      aria-label={`${labels.toggle}：${labels[current]}`}
      title={`${labels.toggle}：${labels[current]}`}
      className="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
    >
      {/* icon only after mount: the stored choice is unknown on the server */}
      {pref && <Icon size={19} aria-hidden="true" />}
    </button>
  );
}
