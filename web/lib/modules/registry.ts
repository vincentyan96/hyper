// Module registry (spec article 3.1): every reorderable block on the home and market pages.
// Titles and source names are copy keys in copy_zh_tw.yaml; the data date is read at render time.
export interface ModuleDef {
  id: string;
  /** copy key of the title, or an indicator key in content/indicators.yaml */
  title: string;
  /** copy key of the data source line shown in the module's ⓘ */
  source: string;
}

export const MODULES = {
  home: [
    { id: "index", title: "snapshot_index", source: "src_twse" },
    { id: "holdings", title: "home_holdings_title", source: "src_holdings" },
    { id: "news", title: "home_news_title", source: "src_news" },
  ],
  market: [
    { id: "report", title: "report_title", source: "src_report" },
    { id: "ahead", title: "ahead_title", source: "src_calendar" },
    { id: "alerts", title: "alert_title", source: "src_market" },
    { id: "week", title: "events_title", source: "src_calendar" },
  ],
  "market-analysis": [
    { id: "move", title: "move_title", source: "src_market" },
    { id: "position", title: "mkt_position_title", source: "src_market" },
    // title from content/indicators.yaml (the indicator with the same id)
    { id: "industry_map", title: "industry_map", source: "src_market" },
    { id: "index", title: "market_index_title", source: "src_twse" },
    { id: "attribution", title: "attr_title", source: "src_twse" },
    { id: "flows", title: "flows_title", source: "src_flows" },
  ],
} as const satisfies Record<string, readonly ModuleDef[]>;

export type ModulePage = keyof typeof MODULES;
