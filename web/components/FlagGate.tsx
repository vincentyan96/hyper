"use client";

import { type Flag, useFlags } from "@/lib/flags";

// Shows its children only while the feature switch is on (lib/flags.ts); otherwise a short notice.
export default function FlagGate({ flag, closed, children }: { flag: Flag; closed: string; children: React.ReactNode }) {
  const flags = useFlags();
  if (!flags[flag]) return <p className="rounded-2xl bg-paper p-6 text-center text-sm text-ink-soft">{closed}</p>;
  return <>{children}</>;
}
