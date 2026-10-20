// Price change with an arrow, coloured the Taiwan way: red up, green down.
// The arrow and sign carry the meaning too, so colour is never the only cue.
export default function Change({
  text,
  value,
  size = "md",
}: {
  text: string;
  value: number | null;
  size?: "md" | "lg";
}) {
  if (value === null) return <span className="text-muted">—</span>;
  const up = value > 0;
  const down = value < 0;
  // price colours only (spec 2.2): red up, green down, grey flat
  const tone = up
    ? "bg-price-up/10 text-price-up"
    : down
      ? "bg-price-down/10 text-price-down"
      : "bg-price-flat/10 text-price-flat";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold tabular-nums ${tone} ${size === "lg" ? "text-base" : "text-sm"}`}
    >
      <span aria-hidden="true">{up ? "▲" : down ? "▼" : "—"}</span>
      {text}
    </span>
  );
}
