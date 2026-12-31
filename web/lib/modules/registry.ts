// Module registry (spec article 3.1): every reorderable block on the home and market pages.
// Titles and source names are copy keys in copy_zh_tw.yaml; the data date is read at render time.
export interface ModuleDef {
  id: string;
  /** copy key of the title, or an indicator key in content/indicators.yaml */
  title: string;
  /** copy key of the data source line shown in the module's ⓘ */
  source: string;
  /** takes the whole row of the two-column layout */
  wide?: boolean;
}

export const MODULES = {
  home: [
    { id: "tracking", title: "home_track_title", source: "src_twse", wide: true },
    { id: "holdings", title: "home_holdings_title", source: "src_holdings" },
    { id: "news", title: "home_news_title", source: "src_news" },
  ],
  market: [
    { id: "report", title: "report_title", source: "src_report" },
    { id: "ahead", title: "ahead_title", source: "src_calendar" },
    { id: "week", title: "events_title", source: "src_calendar" },
  ],
  // 看分析: one list under the reader's card sets (Vincent 2026-12-15)
  "market-analysis": [
    { id: "move", title: "move_title", source: "src_market" },
    { id: "attribution", title: "attr_title", source: "src_twse" },
    { id: "position", title: "mkt_position_title", source: "src_market" },
    { id: "flows", title: "flows_title", source: "src_flows" },
    // titles from content/indicators.yaml (the indicator with the same id)
    { id: "industry_map", title: "industry_map", source: "src_market" },
    { id: "industry_track", title: "industry_track", source: "src_market" },
  ],
  // stock page: one list per analysis tab, shared by every stock
  "stock-fundamental": [
    { id: "position", title: "position_title", source: "src_filings", wide: true },
    { id: "health", title: "health_title", source: "src_finmind", wide: true },
    { id: "peers", title: "peer_table_title", source: "src_market" },
    { id: "valuation", title: "valuation_title", source: "src_market" },
    { id: "dividends", title: "dividends_title", source: "src_market" },
    { id: "events", title: "share_events_title", source: "src_market" },
  ],
  "stock-technical": [
    { id: "kline", title: "kline_title", source: "src_market" },
    { id: "returns", title: "tech_returns_title", source: "src_market" },
    { id: "volume_profile", title: "volume_profile_title", source: "src_market" },
  ],
  "stock-chips": [
    { id: "holders", title: "holders_title", source: "src_flows" },
    { id: "chips", title: "chips_view_inst", source: "src_flows" },
    { id: "margin", title: "chips_view_margin", source: "src_flows" },
  ],
  "stock-industry": [
    { id: "lifecycle", title: "industry_lifecycle_title", source: "src_filings" },
    { id: "moat", title: "industry_moat_title", source: "src_finmind" },
  ],
  "stock-news": [{ id: "news", title: "news_title", source: "src_filings" }],
  "stock-risk": [
    { id: "finance", title: "risk_finance_title", source: "src_finmind" },
    { id: "credit", title: "risk_credit_title", source: "src_finmind" },
    { id: "stress", title: "risk_stress_title", source: "src_market" },
  ],
  "stock-outlook": [{ id: "outlook", title: "outlook_title", source: "src_filings" }],
  "stock-dca": [{ id: "dca", title: "dca_title", source: "src_finmind" }],
} as const satisfies Record<string, readonly ModuleDef[]>;

export type ModulePage = keyof typeof MODULES;
