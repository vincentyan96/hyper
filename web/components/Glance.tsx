// The numbers of a folded section, readable without opening it: up to three columns of label, value
// and a short second line, parted by hairlines.
export interface GlanceItem {
  label: string;
  value: React.ReactNode;
  sub?: string;
  /** Tailwind text colour of the value; ink by default */
  tone?: string;
}

export default function Glance({ items }: { items: (GlanceItem | null | undefined | false)[] }) {
  const shown = items.filter((i): i is GlanceItem => Boolean(i));
  if (!shown.length) return null;
  return (
    <span className="flex divide-x divide-rule">
      {shown.map((i) => (
        <span key={i.label} className="block min-w-0 flex-1 px-3 first:pl-0 last:pr-0">
          <span className="block truncate text-xs text-muted">{i.label}</span>
          <span className={`mt-0.5 block truncate text-[17px] font-semibold leading-snug tracking-tight tabular-nums ${i.tone ?? "text-ink"}`}>
            {i.value}
          </span>
          {i.sub && <span className="block truncate text-xs tabular-nums text-muted">{i.sub}</span>}
        </span>
      ))}
    </span>
  );
}
