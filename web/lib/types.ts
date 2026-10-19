// Shapes of the JSON written by pipeline/build.py

export type Light = "green" | "yellow" | "red" | "na";
export type Zone = "low" | "mid" | "high";

export interface HealthItem {
  dimension: "growth" | "quality" | "safety" | "stability";
  title: string;
  light: Light;
  light_label: string;
  values: Record<string, number | null>;
  text: string;
  peers?: Record<string, { count: number; median: number; median_text: string; above_share: number; equal_share: number }>;
  peer_text?: string;
}

export interface SeriesPoint {
  date: string;
  price: number;
  bands: (number | null)[];
}

export interface Valuation {
  available: boolean;
  metric: "pe" | "pb" | null;
  metric_name: string;
  current: number | null;
  percentile: number | null;
  label: string | null;
  zone: Zone | null;
  years: number | null;
  short_history: boolean | null;
  dividend_yield: number | null;
  dividend_yield_text?: string;
  band_percentiles: number[];
  low_below: number;
  high_above: number;
  band_levels: number[] | null;
  series: SeriesPoint[];
  summary: string;
  notes: string[];
}

export interface ShareEvent {
  date: string;
  kind: "split" | "reduction" | "stock_dividend";
  ratio: number;
  source: string;
}

export interface DividendYear {
  year: number;
  cash: number;
  stock: number;
  times: number;
  ex_dates: string[];
}

export interface Dividends {
  history: DividendYear[];
  yield: { current: number; percentile: number; zone: Zone; label: string } | null;
  next: { ex_date: string; cash: number | null; kind: string } | null;
}

export interface Stock {
  code: string;
  name: string;
  industry: string;
  market: "twse" | "tpex";
  index: string;
  as_of: string;
  financials_period: string | null;
  supported: boolean;
  unsupported_reason?: string;
  health: HealthItem[];
  overview?: { green: number; yellow: number; red: number; na: number; text: string };
  valuation: Valuation;
  dividends: Dividends;
  latest_close: number;
  share_events: ShareEvent[];
  warnings: string[];
  sources: string[];
  disclaimer: string;
  generated_at: string;
}

export interface IndexEntry {
  code: string;
  name: string;
  industry: string;
  index: string;
  supported: boolean;
  close: number;
  dividend_yield: number | null;
  lights: Light[];
  valuation: { zone: Zone; percentile: number; metric: "pe" | "pb" } | null;
}

export interface Copy {
  dimensions: Record<string, string>;
  lights: Record<Light, string>;
  disclaimer: string;
  sources: string[];
  unsupported: Record<string, string>;
  ui: UiCopy;
  about: { title: string; intro: string; sections: { title: string; body: string }[] };
}

export interface UiCopy {
  share_event_kinds: Record<string, string>;
  value_labels: Record<string, string>;
  [key: string]: string | Record<string, string>;
}

export interface MarketDoc {
  generated_at: string;
  index: {
    as_of: string;
    close: number;
    change: number | null;
    change_pct: number | null;
    ytd: number | null;
    one_year: number | null;
    high_52w: number;
    low_52w: number;
    from_high_52w: number;
    from_low_52w: number;
    total_return_years: number | null;
    years: number;
    series: { date: string; close: number }[];
  } | null;
  thermometer: { count: number; median: number; zone: Zone; zones: Record<Zone, number>; histogram: number[] } | null;
  industries: { industry: string; count: number; median: number | null; zone: Zone | null; zones: Record<Zone, number> }[];
  low_below: number;
  high_above: number;
  attribution: Attribution | null;
}

export interface AttributionStock {
  code: string;
  name: string;
  points: number;
  return: number;
  weight: number;
}

export interface Attribution {
  as_of: string;
  close: number;
  change: number;
  change_pct: number;
  attributed: number;
  residual: number;
  count: number;
  excluded: number;
  advancers: number;
  decliners: number;
  up: AttributionStock[];
  down: AttributionStock[];
  industries: { name: string; points: number; return: number; weight: number; count: number }[];
  unverified_industries: string[];
  largest: AttributionStock;
}

export type EtfReturns = { ytd: number | null; one_year: number | null; three_year: number | null; five_year: number | null };

export interface EtfEntry {
  code: string;
  name: string;
  index: string | null;
  saving_rank: number | null;
  close: number;
  trailing_yield: number | null;
  frequency: string;
  payouts_12m: number;
  one_year: number | null;
}

export interface EtfDoc {
  code: string;
  name: string;
  index: string | null;
  fund_type: string | null;
  saving_rank: number | null;
  saving_accounts: number | null;
  as_of: string;
  close: number;
  listed_since: string;
  returns: EtfReturns;
  trailing_yield: number | null;
  payouts_12m: number;
  frequency: string;
  series: { date: string; close: number }[];
  dividends: Dividends;
  share_events: ShareEvent[];
  sources: string[];
  disclaimer: string;
}
