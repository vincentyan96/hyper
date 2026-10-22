// Round badge in front of a stock: the logo from the company's own website (pipeline logos.py)
// on a white disc, or else the English short name (or, without one, the first two characters of
// the name) on a colour picked from the code.
// Purely decorative; the name sits beside it.
const COLORS = ["#d9364c", "#c96a12", "#2f7de1", "#7a4fd6", "#178663", "#c2418f", "#0b7d93", "#5a6b8c"];

function colorFor(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export default function StockLogo({
  code,
  name,
  logo,
  abbr,
  size = 36,
}: {
  code: string;
  name: string;
  logo?: string | null;
  abbr?: string | null;
  size?: number;
}) {
  if (logo)
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-rule"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static export, small fixed-size icon */}
        <img src={logo} alt="" width={size} height={size} loading="lazy" className="h-[78%] w-[78%] object-contain" />
      </span>
    );
  const label = abbr || name.slice(0, 2);
  // shrink longer names so they fit inside the circle
  const scale = abbr ? Math.min(0.4, 1.45 / Math.max(label.length, 1)) : label.length > 1 ? 0.36 : 0.46;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-full font-semibold leading-none tracking-tight text-white shadow-sm"
      style={{ width: size, height: size, background: colorFor(code), fontSize: size * scale }}
    >
      {label}
    </span>
  );
}
