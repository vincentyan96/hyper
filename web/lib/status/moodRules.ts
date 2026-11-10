// 偏正面 / 中性 / 偏負面 (smile / meh / frown icons) for market data: what a number usually means for the market
// as a whole. It describes the number only; it is not a buy or sell signal and does not say
// where prices go next. All cut-offs live here so they can be reviewed and changed in one place.
// Each indicator uses its latest trading day (the data files already hold the latest day).

export type Mood = "green" | "yellow" | "red";

/** `higher`: larger values read as 偏正面; `lower`: smaller values read as 偏正面. */
export interface MoodRule {
  better: "higher" | "lower";
  /** past this value (in the better direction) the reading is 偏正面 */
  good: number;
  /** past this value (in the worse direction) the reading is 偏負面 */
  bad: number;
}

export const MOOD_RULES = {
  // US index one-day change (fraction). A move within ±0.5% is an ordinary day.
  us_index_day: { better: "higher", good: 0.005, bad: -0.005 },
  // TAIEX change over a period of trading days (fraction), the same ±0.5% band for every period.
  index_period: { better: "higher", good: 0.005, bad: -0.005 },
  // TAIEX / TPEx one-day change (fraction), the same band as the US indices.
  index_day: { better: "higher", good: 0.005, bad: -0.005 },
  // US VIX level. Below 15 is usually described as calm and above 25 as stressed markets
  // (the levels commonly cited in CBOE commentary).
  us_vix: { better: "lower", good: 15, bad: 25 },
  // Foreign net buy on the latest day, NTD. ±50 億 is a common size for a notable day.
  foreign_net: { better: "higher", good: 50e8, bad: -50e8 },
  // Investment trust net buy, NTD. Trusts trade less than foreign investors: ±10 億.
  trust_net: { better: "higher", good: 10e8, bad: -10e8 },
  // Dealer net buy (proprietary + hedging), NTD: ±20 億.
  dealer_net: { better: "higher", good: 20e8, bad: -20e8 },
  // Market P/E and P/B: percentile in the last 5 years, the same 20% / 80% cut as the
  // 歷史偏低 / 歷史偏高 badges. A lower valuation position reads as 偏正面.
  market_pe: { better: "lower", good: 0.2, bad: 0.8 },
  market_pb: { better: "lower", good: 0.2, bad: 0.8 },
  // Valuation thermometer: median valuation percentile of the covered stocks, the same 20% / 80% cut.
  thermometer: { better: "lower", good: 0.2, bad: 0.8 },
  // Margin balance: percentile in the last 5 years. Heavy borrowing to buy (high) reads as
  // 偏負面, the same 20% / 80% cut as the badges.
  margin: { better: "lower", good: 0.2, bad: 0.8 },
  // Short balance: percentile in the last 5 years. Many open short sales (high) read as 偏負面.
  short: { better: "lower", good: 0.2, bad: 0.8 },
  // Median revenue growth (YoY) of the covered companies: the same 5% / -10% cut as the
  // growth light in thresholds.yaml.
  revenue_yoy_median: { better: "higher", good: 0.05, bad: -0.1 },
  // Share of covered companies whose trailing-four-quarter EPS grew: above 60% / below 40%.
  eps_growth_share: { better: "higher", good: 0.6, bad: 0.4 },
  // NDC business-cycle score (9–45). 黃紅燈 and 紅燈 (32 and up, described by NDC as
  // 景氣活絡 / 熱絡) read as 偏正面; 藍燈 (16 and below, 景氣低迷) as 偏負面.
  cycle_score: { better: "higher", good: 31, bad: 17 },
  // Number of history-position alerts that are on: none reads as 偏正面, three or more as 偏負面.
  alerts_on: { better: "lower", good: 0.5, bad: 2.5 },
  // Foreign net open interest in TAIEX futures, contracts. Net long reads as 偏正面; a net
  // short beyond 20,000 contracts as 偏負面.
  futures_oi: { better: "higher", good: 0, bad: -20000 },
} as const satisfies Record<string, MoodRule>;

export type MoodKey = keyof typeof MOOD_RULES;

export function moodOf(value: number | null | undefined, rule: MoodRule): Mood | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const v = rule.better === "higher" ? value : -value;
  const good = rule.better === "higher" ? rule.good : -rule.good;
  const bad = rule.better === "higher" ? rule.bad : -rule.bad;
  if (v > good) return "green";
  if (v < bad) return "red";
  return "yellow";
}

export function mood(key: MoodKey, value: number | null | undefined): Mood | null {
  return moodOf(value, MOOD_RULES[key]);
}
