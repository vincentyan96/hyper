import { Info } from "lucide-react";

// Sources and definitions behind a small ⓘ, so the main view stays clean.
export default function Footnote({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group text-xs text-muted">
      <summary
        className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-ink [&::-webkit-details-marker]:hidden"
        aria-label={label}
      >
        <span
          aria-hidden="true"
          className="flex size-[18px] items-center justify-center"
        >
          <Info size={14} />
        </span>
        <span>{label}</span>
      </summary>
      <div className="mt-2 space-y-1.5 leading-relaxed">{children}</div>
    </details>
  );
}
