// Where an item on the 客製化 page leads: the module it comes from, and the tab inside it that shows
// the same number. Pure functions; the ids are the element ids on the market and stock pages.

/** element ids on the market page that differ from the module id */
const MARKET_ANCHOR: Record<string, string> = { week: "events", industry_map: "industry-map", industry_track: "industry-track" };

/** tab of 位階與景氣 that holds a figure, by the part of its id before the colon */
const POSITION_TAB: Record<string, string> = { pe: "valuation", pb: "valuation", thermo: "thermo", cycle: "cycle", vix: "vix" };

export function marketHref(module: string, figure?: string): string {
  const part = figure?.split(":")[0];
  if (part && module === "flows") return `/market/#flows-${part}`;
  if (part && module === "position" && POSITION_TAB[part]) return `/market/#position-${POSITION_TAB[part]}`;
  // a group's average P/E: the group's own page (zone counts belong to the map itself)
  if (figure && module === "industry_map" && part !== "zone") return `/industry/${figure}/`;
  // the rises and falls over a period are listed in the daily report; the module itself holds the charts
  if (figure && module === "move") return "/market/#report";
  return `/market/#${MARKET_ANCHOR[module] ?? module}`;
}

/** element ids on the stock page that differ from the module id */
const STOCK_ANCHOR: Record<string, string> = { position: "company-position", events: "share-events", volume_profile: "advanced" };

export const stockHref = (code: string, module: string): string => `/stock/${code}/#${STOCK_ANCHOR[module] ?? module}`;
