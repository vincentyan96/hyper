// Square tile in front of a stock, shaped like an app icon: the company's own logo (already drawn as
// a full square tile by pipeline/sources/logos.py), or else its English short name (or, without one,
// the first two characters of the name) on plain grey.
// Purely decorative; the name sits beside it.
export default function StockLogo({
  name,
  logo,
  abbr,
  size = 36,
}: {
  name: string;
  logo?: string | null;
  abbr?: string | null;
  size?: number;
}) {
  const box = { width: size, height: size, borderRadius: size * 0.24 };
  if (logo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static export, small fixed-size icon
      <img
        src={logo}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="logo-tile shrink-0 bg-white object-cover"
        style={box}
      />
    );
  const label = abbr || name.slice(0, 2);
  // shrink longer names so they fit inside the tile
  const scale = abbr ? Math.min(0.4, 1.45 / Math.max(label.length, 1)) : label.length > 1 ? 0.36 : 0.46;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center overflow-hidden whitespace-nowrap bg-ink/[0.07] font-semibold leading-none tracking-tight text-ink-soft dark:bg-white/[0.14]"
      style={{ ...box, fontSize: size * scale }}
    >
      {label}
    </span>
  );
}
