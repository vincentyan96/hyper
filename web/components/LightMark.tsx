import type { Light } from "@/lib/types";

// Each light has its own shape (circle / triangle / square / dash), so it can be
// read without relying on color.
const COLOR: Record<Light, string> = {
  green: "var(--color-good)",
  yellow: "var(--color-fair)",
  red: "var(--color-poor)",
  na: "var(--color-muted)",
};

function Shape({ light, size }: { light: Light; size: number }) {
  const fill = COLOR[light];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="shrink-0"
    >
      {light === "green" && <circle cx="6" cy="6" r="5" fill={fill} />}
      {light === "yellow" && <path d="M6 1 11 10.5H1Z" fill={fill} />}
      {light === "red" && (
        <rect x="1.5" y="1.5" width="9" height="9" fill={fill} />
      )}
      {/* not applicable: a grey dashed outline, so it is never read as a light colour */}
      {light === "na" && (
        <circle
          cx="6"
          cy="6"
          r="4.5"
          fill="none"
          stroke={fill}
          strokeWidth="1.3"
          strokeDasharray="2 1.6"
        />
      )}
    </svg>
  );
}

export default function LightMark({
  light,
  label,
  showLabel = false,
  size = 12,
}: {
  light: Light;
  label: string;
  showLabel?: boolean;
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-1.5" title={label}>
      <Shape light={light} size={size} />
      {showLabel ? (
        <span className="text-sm text-ink-soft">{label}</span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </span>
  );
}
