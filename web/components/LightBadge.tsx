import type { Light } from "@/lib/types";

// Color is never the only signal: each light also has an icon and a text label.
const STYLES: Record<Light, { icon: string; className: string }> = {
  green: { icon: "✓", className: "bg-green-50 text-green-800 ring-green-600/30" },
  yellow: { icon: "!", className: "bg-amber-50 text-amber-900 ring-amber-600/40" },
  red: { icon: "✕", className: "bg-red-50 text-red-800 ring-red-600/30" },
  na: { icon: "—", className: "bg-gray-100 text-gray-700 ring-gray-400/40" },
};

export default function LightBadge({ light, label }: { light: Light; label: string }) {
  const style = STYLES[light];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold ring-1 ring-inset ${style.className}`}>
      <span aria-hidden="true">{style.icon}</span>
      {label}
    </span>
  );
}
