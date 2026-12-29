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
    ? "text-price-up"
    : down
      ? "text-price-down"
      : "text-price-flat";
  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold tabular-nums ${tone} ${size === "lg" ? "text-lg" : "text-base"}`}
    >
      <span aria-hidden="true">{up ? "▲" : down ? "▼" : "—"}</span>
      {text}
    </span>
  );
}
