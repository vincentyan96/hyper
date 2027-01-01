// Shapes of the JSON written by pipeline/build.py

export type Zone = "low" | "mid" | "high";

export interface HealthItem {
  dimension: "growth" | "quality" | "safety" | "stability";
  title: string;
  /** 偏正面 / 中性 / 偏負面 from the item's light (thresholds.yaml health); null when it does not apply */
  mood?: "green" | "yellow" | "red" | null;
  values: Record<string, number | null>;
  text: string;
  peers?: Record<string, { count: number; median: number; median_text: string; above_share: number; equal_share: number }>;
  peer_text?: string;
  details?: MetricExplain[];
  history?: {
    title: string;
    kind: "pct" | "times" | "eps";
    points: { period: string; value: number }[];
    lines: { value: number; label: string; tone: "green" | "red" | "zero" }[];
    note: string;
  } | null;
}

export interface MetricExplain {
  key: string;
  label?: string;
  what: string;
  example: string;
  status?: "green" | "yellow" | "red" | null;
  rules?: string[];
}

export interface SeriesPoint {
  date: string;
  price: number;
  bands: (number | null)[];
}

/** Volume by price over the last N trading days (readability spec article 6). */
export interface VolumeProfile {
  days: number;
  start: string;
  end: string;
  last_close: number;
  bins: { low: number; high: number; lots: number }[];
}

export interface Valuation {
  explain?: MetricExplain[];
  pb_position?: { current: number; percentile: number; zone: Zone; label: string };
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
  in_progress?: boolean;
  year: number;
  cash: number;
  stock: number;
  times: number;
  ex_dates: string[];
}

export interface DividendEvent {
  ex_date: string;
  cash: number;
  stock: number;
  pay_date: string | null;
  prev_close: number | null;
  reference_price: number | null;
  /** trading days until the close got back to the pre-ex-date close; null if not yet */
  fill_days: number | null;
  upcoming: boolean;
}

export interface Dividends {
  history: DividendYear[];
  /** one row per ex-date, most recent first (older data files may not have it) */
  events?: DividendEvent[];
  yield: { current: number; percentile: number; zone: Zone; label: string } | null;
  next: { ex_date: string; cash: number | null; kind: string } | null;
}

export interface NewsItem {
  date: string;
  time: string;
  subject: string;
  clause: string;
  body: string;
  /** AI summary lines; null when not summarized or rejected by the checks */
  summary: string[] | null;
}

export interface Stock {
  logo?: string | null;
  abbr?: string | null;
  volume_profile?: VolumeProfile | null;
  technical?: Technical | null;
  risk?: Risk | null;
  chips?: Chips | null;
  holders?: Holders | null;
  credit?: Credit | null;
  company_report?: CompanyReport | null;
  industry_view?: IndustryView | null;
  capex_history?: CapexYear[];
  stress?: Stress | null;
  group_risk?: GroupRisk | null;
  /** inputs of the watchlist's valuation scenarios; null without a positive P/E history */
  scenarios?: { eps: Record<"low" | "base" | "high", number>; pe: Record<"low" | "base" | "high", number> } | null;
  /** price change minus TAIEX change over 20 and 60 trading days */
  relative?: Record<"20" | "60", number | null>;
  news?: NewsItem[];
  price?: { close: number; change: number; change_pct: number; date: string };
  peer_table?: {
    code: string;
    name: string;
    /** false: outside the site's stocks, only the exchanges' latest P/E and yield */
    covered?: boolean;
    pe?: number | null;
    valuation_zone: Zone | null;
    valuation_percentile: number | null;
    dividend_yield: number | null;
  }[];
  /** the AI supply-chain group (or official industry) the peer table lists */
  peer_table_group?: string;
  /** the set the health cards are compared within */
  peer_group?: string;
  financial_basics?: {
    roe: { value: number; period: string } | null;
    pb: { current: number; percentile: number; zone: Zone; label: string } | null;
    dividend_yield: number | null;
  };
  code: string;
  name: string;
  industry: string;
  market: "twse" | "tpex";
  index: string;
  as_of: string;
  financials_period: string | null;
  // TTM EPS on the current share basis; absent in data built before it was added
  eps_ttm?: number | null;
  supported: boolean;
  unsupported_reason?: string;
  health: HealthItem[];
  /** 財報健康: the four items together (thresholds.yaml health.overall) */
  health_mood?: "green" | "yellow" | "red" | null;
  valuation: Valuation;
  dividends: Dividends;
  latest_close: number;
  share_events: ShareEvent[];
  warnings: string[];
  sources: string[];
  disclaimer: string;
  generated_at: string;
}

/** Price facts (pipeline compute/technical.py); gaps and returns are fractions. */
export interface Technical {
  date: string;
  close: number;
  ma: { days: number; value: number; gap: number }[];
  returns: Record<string, number | null>;
  volume_lots: number | null;
  volume_ratio: number | null;
  amplitude: number | null;
  year_high: number;
  year_low: number;
  year_position: number | null;
  series: { date: string; close: number; ma20: number | null; ma60: number | null }[];
}

export type HolderKey = "foreign" | "directors" | "margin" | "short";

/** Who holds the issued shares (pipeline compute/holders.py); lots are 1,000 shares. */
export interface Holders {
  date: string;
  issued_lots: number;
  change_days: number;
  slices: { key: HolderKey; lots: number; ratio: number; change_lots: number | null; date: string | null }[];
  other_ratio: number;
  /** net buying in lots over change_days: these two publish no holdings */
  flows: { trust: number | null; dealer: number | null };
}

export interface Credit {
  period: string;
  borrowings: number;
  borrowing_ratio: number;
  short_borrowings: number;
  cash: number;
  cash_to_short: number | null;
  net_cash: number;
  total_assets?: number;
  /** 偏正面 / 中性 / 偏負面 per figure (thresholds.yaml risk.credit) */
  moods?: Record<"borrowing_ratio" | "cash_to_short" | "net_cash", "green" | "yellow" | "red">;
}

export interface Stress {
  window: number;
  episodes: { start: string; end: string; market: number; stock: number }[];
  beta: number | null;
  drawdown: { date: string; value: number }[];
}

export interface GroupRisk {
  name: string;
  count: number;
  revenue_yoy_median: number | null;
  return_250_median: number | null;
  revenue_yoy: number | null;
  return_250: number | null;
}

/** AI summary of the company's annual report (pipeline summarize/company_report.py). */
export interface CompanyReport {
  position: Record<"business" | "products" | "market" | "ai_role" | "advantages" | "disadvantages" | "transformation", string[]>;
  outlook: Record<"rnd" | "new_products" | "capacity" | "plans", string[]>;
  report_year: number;
  source_url: string;
  model: string;
  created_at: string;
  /** 營業比重 as written in the report, checked against the source (summarize/product_mix.py) */
  product_mix?: { year: string; items: { name: string; share: number }[] } | null;
}

/** Capital spending by year (pipeline compute/capex.py): NTD, capex shown positive. */
export interface CapexYear {
  year: number;
  /** quarters in the year: 4, or fewer for the latest year to date */
  quarters: number;
  capex: number;
  depreciation: number | null;
  capex_to_revenue: number | null;
}

export type OutlookTopic =
  | "supply_chain" | "pricing" | "customers" | "market_share" | "demand" | "technology" | "substitutes" | "competitors";

/** 產業面 tab (pipeline compute/moat.py, summarize/industry_outlook.py); group revenue is in groups.json. */
export interface IndustryView {
  margin: {
    from: string; to: string; quarters: number; latest: number; mean: number; low: number; high: number; stdev: number;
    series: { period: string; value: number }[];
  } | null;
  cost_shock: { base: [string, string]; shock: [string, string]; base_margin: number; shock_margin: number; change: number } | null;
  working_days: {
    now: WorkingDays | null;
    year_ago: WorkingDays | null;
  } | null;
  report: {
    lifecycle: { topic: OutlookTopic; text: string; quote: string }[];
    moat: { topic: OutlookTopic; text: string; quote: string }[];
    stage: { value: string; quote: string };
    report_year: number;
    source_url: string;
    model: string;
    created_at: string;
  } | null;
}

export interface WorkingDays {
  period: string;
  receivable: number | null;
  payable: number | null;
  inventory: number | null;
  cycle: number | null;
}

/** A group's revenue on a constant set of companies (pipeline compute/moat.py group_revenue). */
export interface GroupLifecycle {
  companies: number;
  members: number;
  years: { year: number; revenue: number }[];
  cagr: number | null;
  cagr_from: number;
  cagr_to: number;
  ttm_yoy: number;
  stage: "growth" | "mature" | "decline" | null;
}

export interface Risk {
  /** one-year range on the current share basis */
  high?: number;
  high_date?: string;
  low?: number;
  low_date?: string;
  last?: number;
  days: number;
  volatility: number;
  max_drawdown: number;
  drawdown_from: string;
  drawdown_to: string;
  current_drawdown: number;
  worst_day: number;
  worst_day_date: string;
}

export type ChipKind = "foreign" | "trust" | "dealer";

/** Institutional net buying and margin balances, in lots (pipeline compute/chips.py). */
export interface Chips {
  date: string;
  net: Record<ChipKind, Record<string, number | null>>;
  streak: Record<ChipKind, number>;
  margin: {
    date: string;
    balance: number;
    short: number;
    usage: number | null;
    change: Record<string, number | null>;
    short_change: Record<string, number | null>;
  } | null;
  series: ({ date: string; margin: number | null } & Record<ChipKind, number>)[];
}

/** Compact facts per stock for the watchlist horizon views. */
export interface Signals {
  amplitude: number | null;
  volume_ratio: number | null;
  ret: Record<string, number | null> | null;
  ma5_gap: number | null;
  ma20_gap: number | null;
  ma60_gap: number | null;
  year_position: number | null;
  foreign_5d: number | null;
  trust_5d: number | null;
  margin_5d: number | null;
  volatility: number | null;
}

export interface IndexEntry {
  code: string;
  name: string;
  industry: string;
  index: string;
  market: "twse" | "tpex" | "emerging";
  supported: boolean;
  close: number;
  change_pct?: number | null;
  /** close x common shares, NT$; null when the share count is unknown */
  market_value?: number | null;
  /** site path of the company's own website logo, when one was found */
  logo?: string | null;
  /** English short name for the badge when there is no logo */
  abbr?: string | null;
  signals?: Signals;
  dividend_yield: number | null;
  valuation: { zone: Zone; percentile: number; metric: "pe" | "pb" } | null;
}

export interface Copy {
  dimensions: Record<string, string>;
  disclaimer: string;
  sources: string[];
  unsupported: Record<string, string>;
  ui: UiCopy;
  about: {
    title: string;
    intro: string;
    rules_label: string;
    scale_note: string;
    sections: { title: string; body: string }[];
    cards: {
      key: "growth" | "quality" | "safety" | "stability" | "valuation";
      title: string;
      question: string;
      formula: string;
      scales: { name: string; segments: { tone: "green" | "yellow" | "red" | "low" | "mid" | "high"; text: string }[] }[];
    }[];
  };
}

export interface UiCopy {
  share_event_kinds: Record<string, string>;
  value_labels: Record<string, string>;
  [key: string]: string | Record<string, string>;
}

/** Industry map (readability spec article 5): one tile per official industry. */
export interface IndustryMapDoc {
  as_of: string;
  min_count: number;
  industries: {
    industry: string;
    count: number;
    valuation_median: number | null;
    valuation_zone: Zone | null;
    revenue_yoy_median: number | null;
    revenue_count: number;
    change: number | null;
  }[];
  /** AI theme tiles (pipeline config/themes.yaml), same values as the industry tiles */
  themes?: ThemeTile[];
}

export interface ThemeTile {
  industry: string;
  key: string;
  note: string | null;
  count: number;
  valuation_median: number | null;
  valuation_zone: Zone | null;
  revenue_yoy_median: number | null;
  revenue_count: number;
  change: number | null;
  members: { code: string; name: string; covered: boolean }[];
}

export interface MarketDoc {
  industry_map?: IndustryMapDoc | null;
  generated_at: string;
  index: {
    as_of: string;
    close: number;
    change: number | null;
    change_pct: number | null;
    ytd: number | null;
    ytd_low: number;
    ytd_high: number;
    one_year: number | null;
    high_52w: number;
    low_52w: number;
    from_high_52w: number;
    from_low_52w: number;
    total_return_years: number | null;
    years: number;
    series: { date: string; close: number }[];
  } | null;
  thermometer: { count: number; median: number; zone: Zone; zones: Record<Zone, number>; histogram: number[]; status?: IndicatorStatus } | null;
  industries: { industry: string; count: number; median: number | null; zone: Zone | null; zones: Record<Zone, number> }[];
  low_below: number;
  high_above: number;
  attribution: Attribution | null;
  valuation: MarketValuation | null;
  margin: MarginSummary | null;
  foreign: ForeignSummary | null;
  trust: ForeignSummary | null;
  dealer?: ForeignSummary | null;
  short: BalanceSummary | null;
  report: MarketReport | null;
  events_3m: MarketEvent[];
  vix_position: { percentile: number; since: string; prev: number; year_ends?: YearEnd[]; status?: IndicatorStatus } | null;
  tpex: {
    close: number;
    change: number;
    change_pct: number;
    as_of: string;
    /** change over each period (same days as TAIEX periods); older files lack it */
    periods?: { days: number; change: number }[];
    /** closes behind the longest period, oldest first */
    closes?: { date: string; close: number }[];
    /** one-year range (older files lack it) */
    low_52w?: number;
    high_52w?: number;
  } | null;
  periods: {
    as_of: string;
    years: number;
    items: { days: number; change: number; higher: number; lower: number; percentile: number; count: number; since: string; status?: IndicatorStatus }[];
  } | null;
  us: { symbol: string; name: string; close: number; change: number; change_1d?: number; as_of: string }[];
  vix: { close: number; change: number; change_1d?: number; as_of: string } | null;
  calendar: {
    week_start: string;
    week_end: string;
    events: { date: string; weekday: string; time: string | null; name: string; source: string | null }[];
    next: { date: string; weekday: string; time: string | null; name: string; source: string | null } | null;
  };
  events: string[];
  /** the week's facts behind `events`, as numbers (absent before the pipeline added it) */
  week?: {
    taiex: WeekChange | null;
    spx: WeekChange | null;
    /** further indices a tile can show (older files lack them) */
    tpex?: WeekChange | null;
    dji?: WeekChange | null;
    ixic?: WeekChange | null;
    sox?: WeekChange | null;
    vix: WeekChange | null;
    foreign_streak: { days: number; side: "buy" | "sell"; total: number; end: string } | null;
  };
  alerts: {
    key: string;
    on: boolean;
    level: "low" | "mid" | "high" | "none";
    badge: string;
    /** module colour: green not met, yellow just past, red met or clearly past */
    tone?: "green" | "yellow" | "red";
    rule: string;
    text: string;
  }[];
  dates: Partial<Record<"quotes" | "valuation" | "margin" | "foreign" | "futures" | "us" | "periods", string>>;
  futures: {
    as_of: string;
    recent_days: number;
    investors: { key: "foreign" | "trust" | "dealer"; net: number; change_1d: number | null; change_recent: number | null }[];
    series: { date: string; value: number }[];
    /** foreign net open interest: change over each period, range and whole history (older files lack them) */
    periods?: { days: number; change: number }[];
    low?: number;
    high?: number;
    since?: string;
    history?: { date: string; value: number }[];
    /** daily changes of the foreign net position this week */
    week?: FlowWeekData | null;
  } | null;
  cycle: CycleSummary | null;
}

export interface ValuationPosition {
  current: number;
  percentile: number;
  zone: Zone;
  median: number;
  p25: number;
  p75: number;
  low: number;
  high: number;
  series: { date: string; value: number }[];
  windows: { key: string; percentile: number; low: number; high: number; count: number; since: string }[];
  /** last value of each finished year (older files lack it) */
  year_ends?: YearEnd[];
  status?: IndicatorStatus;
}

export interface YearEnd {
  year: number;
  date: string;
  value: number;
}

export interface FlowWeekData {
  days: { date: string; value: number }[];
  total: number;
}

export interface MarketValuation {
  as_of: string;
  years: number;
  count: number;
  universe_count: number;
  value_share: number | null;
  profitable: number;
  pe: ValuationPosition | null;
  pb: ValuationPosition | null;
  full_market: {
    latest: { date: string; pe: number; pb: number; count: number; count_pe: number; count_pb: number };
    days: number;
    first: string;
  } | null;
}

export type MarginSummary = BalanceSummary;

export interface ForeignSummary {
  as_of: string;
  /** latest trading day; `prev` is the one before */
  net: number;
  prev: number | null;
  sums: { days: number; net: number }[];
  ytd: number;
  buy_days: number;
  sell_days: number;
  days: number;
  series: { date: string; value: number }[];
  /** window of the period ranges, years (older files lack it) */
  years?: number;
  /** total over each period with its buy / sell days and the range of same-length totals (NTD) */
  periods?: { days: number; net: number; buy_days: number; sell_days: number; low: number; high: number; percentile: number }[];
  /** this calendar week's daily amounts and their total (older files lack it) */
  week?: FlowWeekData | null;
}

export type CycleSignal = "藍" | "黃藍" | "綠" | "黃紅" | "紅";

export interface CycleSummary {
  month: string;
  score: number;
  signal: CycleSignal;
  streak: number;
  prev: { month: string; score: number; signal: CycleSignal } | null;
  leading: number | null;
  leading_mom: number | null;
  coincident: number | null;
  coincident_mom: number | null;
  first_month: string;
  history: { month: string; score: number; signal: CycleSignal }[];
  status?: IndicatorStatus;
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
  /** day change on the split-adjusted closes; older files lack it */
  change_pct?: number | null;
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

/** Result of the single status function in the pipeline (pipeline/compute/indicator_status.py). */
export interface IndicatorStatus {
  indicator: string;
  name: string;
  level: "low" | "mid" | "high" | "none";
  badge: string;
  what: string;
  calc: string;
  period: string;
  rule: string;
  now: string;
}

export interface BalanceSummary {
  as_of: string;
  balance: number;
  prev: number;
  percentile: number;
  high: number;
  high_date: string;
  low: number;
  low_date: string;
  years: number;
  series: { date: string; value: number }[];
  periods: { days: number; change: number; pct: number; percentile: number; status?: IndicatorStatus }[];
  status?: IndicatorStatus;
  /** this calendar week's daily amounts and their total (older files lack it) */
  week?: FlowWeekData | null;
}

export interface MarketEvent {
  date: string;
  weekday: string;
  name: string;
  time: string | null;
  kind: "macro" | "dividend";
  code: string | null;
  source: string | null;
  soon: boolean;
}

export interface WeekChange {
  from: number;
  to: number;
  change: number;
  start: string;
  end: string;
}

export interface MarketReport {
  as_of: string;
  generated_at: string;
  source: "template" | "ai";
  /** "analysis": AI analysis sections (prompt v2); absent: the fixed-sentence fact list */
  kind?: "analysis";
  stale: boolean;
  earnings?: { period: string; count: number; revenue_yoy_median: number; eps_growth_share: number } | null;
  sections: {
    key: string;
    title: string;
    lines: string[];
    text?: string;
    /** 台股 / 美股與全球市場, analysis sections only */
    group?: string;
    /** an outlook section with conditional scenarios */
    scenario?: boolean;
  }[];
}

/** Daily holdings brief for the AI assistant page (pipeline compute/brief.py). */
export interface BriefEvent {
  kind: "news" | "ex" | "chips" | "range";
  text: string;
  /** AI summary lines of an announcement, when it passed the checks */
  summary?: string[] | null;
}

export interface StockBrief {
  name: string;
  href: string | null;
  date: string | null;
  price: string | null;
  events: BriefEvent[];
  /** the day's shared AI summary, 1-3 sentences; empty when none passed the checks (stocks only) */
  ai?: string[];
  chart?: {
    /** one close per entry of DailyBrief.days, current share basis */
    closes: (number | null)[];
    /** 0 = one-year low, 1 = one-year high */
    year: number | null;
    /** net buy over five trading days, lots */
    chips: Partial<Record<"foreign" | "trust" | "dealer", number>> | null;
  };
}

export interface DailyBrief {
  generated_at: string;
  as_of: string | null;
  /** trading days of the charts, oldest first, and the TAIEX close on each (absent in older files) */
  days?: string[];
  index?: number[];
  stocks: Record<string, StockBrief>;
}

/** groups.json: every listed and OTC company and the industry groups of the industry map. */
export interface GroupStock {
  name: string;
  market: "twse" | "tpex";
  pe: number | null;
  eps: number | null;
  gross_margin: number | null;
  period: string | null;
  /** industry-page metrics (older files lack them): TTM operating margin and ROE, latest single-quarter
   * revenue / net income growth, close ÷ (latest quarter EPS × 4), TTM free cash flow (NTD, covered only) */
  operating_margin?: number | null;
  revenue_yoy?: number | null;
  revenue_qoq?: number | null;
  profit_yoy?: number | null;
  profit_qoq?: number | null;
  forward_pe?: number | null;
  fcf?: number | null;
  /** TTM FCF ÷ TTM revenue of the same quarters; fcf_period is the quarter the FCF ends */
  fcf_margin?: number | null;
  fcf_period?: string | null;
  eps_ttm_yoy?: number | null;
  /** trailing P/E ÷ (TTM EPS growth × 100); null unless both are positive */
  peg?: number | null;
  roe?: number | null;
  /** group keys, primary first */
  groups: string[];
  /** has a full stock analysis page */
  covered: boolean;
}

export interface GroupTile {
  key: string;
  name: string;
  note?: string | null;
  kind: "official" | "ai" | "tag";
  avg_pe: number | null;
  pe_count: number;
  count: number;
  /** member codes by market value, high to low */
  members: string[];
  lifecycle?: GroupLifecycle | null;
}

export interface GroupsDoc {
  as_of: string | null;
  groups: GroupTile[];
  stocks: Record<string, GroupStock>;
  basis: { code: string; group: string; basis?: string; source?: string }[];
}
