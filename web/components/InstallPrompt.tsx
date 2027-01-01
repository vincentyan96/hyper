"use client";

import { Share, SquarePlus, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import HyMark from "@/components/HyMark";
import { type InstallWay, externalUrl, installWay } from "@/lib/install";

const SEEN_KEY = "install-seen";
interface PromptEvent extends Event {
  prompt: () => Promise<void>;
}

// Offer to put the site on the home screen (spec B5): Android gets the browser's install dialog from
// one tap, iPhone the two steps to do by hand, and a reader inside LINE a way out to the browser.
// Closing it is remembered on this device.
export default function InstallPrompt({ text }: { text: Record<"title" | "lead" | "install" | "ios_1" | "ios_2" | "in_app" | "open" | "close", string> }) {
  const { gateOpen } = useAuth();
  const path = usePathname();
  const [event, setEvent] = useState<PromptEvent | null>(null);
  const [way, setWay] = useState<InstallWay>(null);
  const [line, setLine] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
    } catch {
      return; // storage blocked: it could not be closed for good, so it is not shown
    }
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    const look = (canPrompt: boolean) => setWay(installWay(navigator.userAgent, { standalone, canPrompt, touchPoints: navigator.maxTouchPoints }));
    look(false);
    setLine(/\bLine\//.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault(); // shown from our own button instead
      setEvent(e as PromptEvent);
      look(true);
    };
    const onInstalled = () => setWay(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!way || gateOpen || path.startsWith("/intro")) return null;
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // ignore
    }
    setWay(null);
  };
  const install = async () => {
    await event?.prompt();
    close();
  };
  const button = "flex min-h-11 shrink-0 items-center rounded-full bg-button px-4 text-sm font-semibold text-on-button";
  return (
    <aside aria-label={text.title} className="fixed inset-x-3 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md glass rounded-3xl border p-4 shadow-xl sm:bottom-6">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-paper text-ink">
          <HyMark className="h-6 w-auto text-mark" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">{text.title}</p>
          <p className="text-xs text-ink-soft">{way === "in-app" ? text.in_app : text.lead}</p>
        </div>
        <button type="button" onClick={close} aria-label={text.close} className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center text-muted">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {way === "prompt" && (
        <button type="button" onClick={install} className={`${button} mt-3 w-full justify-center`}>
          {text.install}
        </button>
      )}
      {way === "ios" && (
        <ol className="mt-3 space-y-2 text-sm text-ink">
          <li className="flex items-center gap-2">
            <Share size={18} aria-hidden="true" className="shrink-0 text-brand" />
            {text.ios_1}
          </li>
          <li className="flex items-center gap-2">
            <SquarePlus size={18} aria-hidden="true" className="shrink-0 text-brand" />
            {text.ios_2}
          </li>
        </ol>
      )}
      {way === "in-app" && line && (
        <a href={externalUrl(window.location.href)} className={`${button} mt-3 w-full justify-center`}>
          {text.open}
        </a>
      )}
    </aside>
  );
}
