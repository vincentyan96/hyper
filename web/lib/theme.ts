// Design tokens as CSS variables, for chart libraries that take colours as props. They follow
// light / dark mode automatically because the variables are redefined in app/globals.css.
export const THEME = {
  ink: "var(--color-ink)",
  inkSoft: "var(--color-ink-soft)",
  muted: "var(--color-muted)",
  rule: "var(--color-rule)",
  grid: "var(--color-rule)",
  /** the main line of a chart, and its softer fills */
  line: "var(--color-line)",
  lineSoft: "color-mix(in srgb, var(--color-line) 35%, transparent)",
  lineFaint: "color-mix(in srgb, var(--color-line) 15%, transparent)",
  stock: "var(--color-stock)",
  etf: "var(--color-etf)",
  portfolio: "var(--color-portfolio)",
  neutral: "var(--color-muted)",
  good: "var(--color-good)",
  poor: "var(--color-poor)",
} as const;
