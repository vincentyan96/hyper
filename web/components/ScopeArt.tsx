import type { Scope } from "@/components/CustomBoard";

// Line drawings on the four buttons of the 客製化 page (spec C1): a house, a rising and falling line,
// stacked sheets and candles. Pictures only, not data. pathLength 1 lets .art-draw draw every line alike.
const QUIET: Record<Scope, string[]> = {
  home: ["M8 44V22L30 6l22 16v22", "M4 44h52"],
  market: ["M4 44h52", "M4 30h52", "M4 16h52"],
  etf: ["M6 32l24 11 24-11", "M6 23l24 11 24-11"],
  stock: ["M12 12v8", "M12 36v8", "M48 4v6", "M48 24v10", "M8 20h8v16H8z", "M44 10h8v14h-8z"],
};
const MAIN: Record<Scope, string[]> = {
  home: ["M23 44V31h14v13"],
  market: ["M4 38l12-12 9 7 13-20 8 8 10-13"],
  etf: ["M30 4l24 10-24 11L6 14z"],
  stock: ["M30 6v8", "M30 36v8", "M26 14h8v22h-8z"],
};
const HUE: Record<Scope, string> = {
  home: "var(--color-portfolio)",
  market: "var(--color-market)",
  etf: "var(--color-etf)",
  stock: "var(--color-stock)",
};

export default function ScopeArt({ scope, index }: { scope: Scope; index: number }) {
  return (
    <svg viewBox="0 0 60 50" className="art-draw h-12 w-auto" style={{ "--i": index } as React.CSSProperties} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {QUIET[scope].map((d) => (
        <path key={d} d={d} pathLength={1} stroke="currentColor" strokeOpacity={0.28} strokeWidth={1.75} />
      ))}
      {MAIN[scope].map((d) => (
        <path key={d} d={d} pathLength={1} stroke={HUE[scope]} strokeWidth={2.5} />
      ))}
    </svg>
  );
}
