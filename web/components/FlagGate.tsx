"use client";

import { EtfIcon } from "@/components/Icons";
import { type Flag, useFlags } from "@/lib/flags";

// Shows its children only while the feature switch is on (lib/flags.ts); otherwise a short notice.
export default function FlagGate({ flag, closed, children }: { flag: Flag; closed: string; children: React.ReactNode }) {
  const flags = useFlags();
  if (!flags[flag]) 
    return (
      <div className="wide-page flex min-h-[56dvh] flex-col items-center justify-center gap-4 text-center text-muted">
        <EtfIcon size={40} />
        <p className="text-sm text-ink-soft">{closed}</p>
      </div>
    );
  return <>{children}</>;
}
