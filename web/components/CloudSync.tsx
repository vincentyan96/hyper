"use client";

import { useEffect } from "react";

import { useAuth } from "@/components/AuthProvider";

const PUSH_EVERY_MS = 4_000;
const PULL_AFTER_MS = 60_000;

// Keeps a signed-in reader's data the same on every device (lib/sync/cloud.ts): read on sign-in and
// on coming back to the page, saved a few seconds after a change and when the page is left. A failed
// attempt changes nothing on this device and is made again.
export default function CloudSync() {
  const { user, setSync } = useAuth();
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    let pulled = 0;
    const run = async (what: "pull" | "push") => {
      try {
        const api = await import("@/lib/sync/cloud");
        if (!live) return;
        await api[what]();
        if (what === "pull") pulled = Date.now();
        if (live) setSync("ok");
      } catch {
        if (live) setSync("failed");
      }
    };
    setSync("working");
    run("pull");
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") run(pulled ? "push" : "pull");
    }, PUSH_EVERY_MS);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") run("push");
      else if (Date.now() - pulled > PULL_AFTER_MS) run("pull");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [uid, setSync]);
  return null;
}
