// "Data update delayed" check (spec 7.3). Pure functions: the current time is passed in.
// All times are Taiwan time (UTC+8) whatever the viewer's time zone.

export interface SiteStatus {
  generated_at: string;
  dates: {
    quotes: string | null;
    margin: string | null;
    foreign: string | null;
  };
  news_updated_at: string | null;
  holidays: string[];
}

export type DelayKey = "quotes" | "foreign" | "margin" | "news";

export interface Delay {
  key: DelayKey;
  /** the date (or date and time for news) of what the site shows now */
  shown: string | null;
}

// By when each trading day's data should be on the site: [days after the trading day, Taiwan time].
// quotes and foreign: the 18:30 run. margin: the 21:30 evening run, with the 07:30 run the next
// morning as a second chance, so only flagged after 09:00 the next day.
const DEADLINE: Record<"quotes" | "foreign" | "margin", [number, string]> = {
  quotes: [0, "20:00"],
  foreign: [0, "20:00"],
  margin: [1, "09:00"],
};
// news: the 07:30 run every day, flagged after 09:00
const NEWS_DEADLINE = "09:00";
const NEWS_RUN_FROM = "07:00";

function taipei(now: Date): string {
  // "YYYY-MM-DDTHH:MM"
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 16);
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isTradingDay(
  day: string,
  holidays: readonly string[],
): boolean {
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  return wd !== 0 && wd !== 6 && !holidays.includes(day);
}

/** The latest trading day whose deadline has passed. */
export function expectedDay(
  now: Date,
  [after, time]: [number, string],
  holidays: readonly string[],
): string {
  const t = taipei(now);
  let d = t.slice(0, 10);
  for (let i = 0; i < 40; i++, d = addDays(d, -1)) {
    if (isTradingDay(d, holidays) && `${addDays(d, after)}T${time}` <= t)
      return d;
  }
  return d;
}

export function delays(now: Date, s: SiteStatus): Delay[] {
  const out: Delay[] = [];
  for (const key of ["quotes", "foreign", "margin"] as const) {
    const have = s.dates[key];
    if (have !== null && have < expectedDay(now, DEADLINE[key], s.holidays))
      out.push({ key, shown: have });
  }
  const t = taipei(now);
  const day =
    t.slice(11) >= NEWS_DEADLINE ? t.slice(0, 10) : addDays(t.slice(0, 10), -1);
  if (
    s.news_updated_at === null ||
    s.news_updated_at < `${day}T${NEWS_RUN_FROM}`
  )
    out.push({ key: "news", shown: s.news_updated_at });
  return out;
}
