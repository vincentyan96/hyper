// Design tokens as CSS variables, for chart libraries that take colours as props. They follow
// light / dark mode automatically because the variables are redefined in app/globals.css.
export const THEME = {
  ink: "var(--color-ink)",
  inkSoft: "var(--color-ink-soft)",
  muted: "var(--color-muted)",
  rule: "var(--color-rule)",
  grid: "var(--color-rule)",
  brand: "var(--color-brand)",
  brandSoft: "color-mix(in srgb, var(--color-brand) 35%, transparent)",
  brandFaint: "color-mix(in srgb, var(--color-brand) 15%, transparent)",
  stock: "var(--color-stock)",
  etf: "var(--color-etf)",
  portfolio: "var(--color-portfolio)",
  neutral: "var(--color-muted)",
  good: "var(--color-good)",
  poor: "var(--color-poor)",
} as const;
