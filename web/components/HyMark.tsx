import { MARK_H, MARK_PATH, MARK_W } from "@/lib/brand";

// HYalpha logo mark as a vector (lib/brand.ts)
export default function HyMark({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${MARK_W} ${MARK_H}`} className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" fillRule="evenodd" d={MARK_PATH} />
    </svg>
  );
}
