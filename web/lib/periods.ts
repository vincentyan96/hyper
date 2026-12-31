// One set of look-back periods for the whole app, in words people use. Trading days: a month is 20
// and a quarter 60, the same lengths the pipeline computes. Pure functions.

/** What every module shows side by side; 10 and 30 days stay in the full tables only. */
export const MAIN_PERIODS: readonly number[] = [5, 20, 60];

export const isMainPeriod = (days: number) => MAIN_PERIODS.includes(days);

/** Copy key of a period's name, e.g. 近 1 個月 for 20 trading days. */
export function periodKey(days: number): string {
  return `period_${days}`;
}

/** "近 5 日買超；近 1 個月、近 3 個月賣超。" — or one word when every period agrees. A zero says nothing. */
export function signSentence(
  rows: readonly { label: string; value: number }[],
  words: { up: string; down: string; all: string; part: string; join: string; between: string; end: string },
): string {
  const up = rows.filter((r) => r.value > 0).map((r) => r.label);
  const down = rows.filter((r) => r.value < 0).map((r) => r.label);
  const say = (names: string[], word: string, all: boolean) =>
    (all && names.length > 1 ? words.all : words.part).replace("{periods}", names.join(words.join)).replace("{word}", word);
  const parts = [
    { names: up, word: words.up },
    { names: down, word: words.down },
  ].filter((p) => p.names.length > 0);
  if (parts.length === 0) return "";
  // the side holding the latest period is said first
  parts.sort((a, b) => rows.findIndex((r) => r.label === a.names[0]) - rows.findIndex((r) => r.label === b.names[0]));
  return parts.map((p) => say(p.names, p.word, parts.length === 1)).join(words.between) + words.end;
}

export const DEFAULT_PERIOD = 20;

/** The saved choice, or the default when it is not one of the main periods. */
export function parsePeriod(raw: string | null): number {
  const n = Number(raw);
  return isMainPeriod(n) ? n : DEFAULT_PERIOD;
}
