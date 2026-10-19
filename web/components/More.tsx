// Advanced details stay folded until someone wants them ("one point per screen").
export default function More({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-xl border border-rule">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        {label}
        <svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 10 10"
          className="text-muted transition-transform group-open:rotate-180"
        >
          <path
            d="M1 3l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </summary>
      <div className="space-y-5 border-t border-rule px-4 py-4">{children}</div>
    </details>
  );
}
