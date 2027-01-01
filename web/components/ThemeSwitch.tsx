"use client";

import type { MotionValue } from "motion/react";
import { useEffect, useState } from "react";

import EclipseToggle from "@/components/eclipse/EclipseToggle";
import { loadThemePref, resolveTheme, saveThemePref, systemDark, type ThemePref } from "@/lib/colorScheme";
import { SWITCH_W, THUMB_H } from "@/lib/eclipse";
import { moveTheme, themeProgress } from "@/lib/themeProgress";

export type ThemeText = Record<"title" | "dark_mode" | "following" | "follow", string>;

/** fired when the choice changes, so the switch and the line beside it agree */
const PREF_EVENT = "hyper:theme-pref";

function choose(pref: ThemePref) {
  saveThemePref(pref);
  window.dispatchEvent(new Event(PREF_EVENT));
}

/** Light / dark switch. Until it is used the site follows the device; using it is the choice. */
export function ThemeSwitch({ label, trackHeight }: { label: string; trackHeight: number }) {
  // drawn after mount: the theme in use is unknown on the server
  const [progress, setProgress] = useState<MotionValue<number> | null>(null);
  useEffect(() => setProgress(themeProgress()), []);
  return (
    <span className="block shrink-0" style={{ width: trackHeight * SWITCH_W, height: trackHeight * THUMB_H }}>
      {progress && <EclipseToggle progress={progress} label={label} trackHeight={trackHeight} onSettle={(dark) => choose(dark ? "dark" : "light")} />}
    </span>
  );
}

/** The switch in the account panel, with the way back to following the device. */
export function ThemeRow({ text, divided }: { text: ThemeText; divided: boolean }) {
  const [pref, setPref] = useState<ThemePref | null>(null);

  useEffect(() => {
    const read = () => setPref(loadThemePref());
    read();
    window.addEventListener(PREF_EVENT, read);
    return () => window.removeEventListener(PREF_EVENT, read);
  }, []);

  // while following the device, change along with it
  useEffect(() => {
    if (pref !== "system") return;
    const mq = systemDark();
    const onChange = () => moveTheme(resolveTheme("system"));
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  return (
    <div className={`flex items-center justify-between gap-4 ${divided ? "border-t border-rule pt-5" : ""}`}>
      <div className="min-w-0">
        <p className="text-[17px] font-semibold text-ink">{text.title}</p>
        {pref === "system" && <p className="text-[13px] leading-snug text-muted">{text.following}</p>}
        {pref && pref !== "system" && (
          <button
            type="button"
            onClick={() => {
              choose("system");
              moveTheme(resolveTheme("system"));
            }}
            className="-ml-2 h-11 rounded-full px-2 text-[15px] text-accent"
          >
            {text.follow}
          </button>
        )}
      </div>
      <ThemeSwitch label={text.dark_mode} trackHeight={36} />
    </div>
  );
}
