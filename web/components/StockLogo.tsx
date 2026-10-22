// Round badge in front of a stock: a generated mark (short name on a colour picked from the
// code), not the company's trademark logo. Purely decorative; the name sits beside it.
const COLORS = ["#d9364c", "#c96a12", "#2f7de1", "#7a4fd6", "#178663", "#c2418f", "#0b7d93", "#5a6b8c"];

function colorFor(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export default function StockLogo({ code, name, size = 36 }: { code: string; name: string; size?: number }) {
  const label = name.slice(0, 2);
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none text-white shadow-sm"
      style={{ width: size, height: size, background: colorFor(code), fontSize: size * (label.length > 1 ? 0.36 : 0.46) }}
    >
      {label}
    </span>
  );
}
