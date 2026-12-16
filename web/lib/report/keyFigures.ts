// 研發擴產 key figures (Vincent 2026-12-15, S4): numbers quoted word for word in the annual report
// statements (already checked against the report text by the pipeline), picked by pattern so the
// tile shows the report's own number. Forward-looking sentences (預計, 計畫) are skipped.
// Pure functions.

export interface KeyFigure {
  key: "rnd_ratio" | "patents";
  /** the number as written in the statement, e.g. "2.7%" or "3,479 件" */
  value: string;
  /** the statement it comes from */
  source: string;
}

const FORWARD = /預計|計畫|將於|目標/;
const RND = /研發|研究發展|R&D/i;

/** R&D spending as a share of revenue: the first percentage in a statement about R&D spending. */
export function rndRatio(lines: readonly string[]): KeyFigure | null {
  for (const line of lines) {
    if (!RND.test(line) || FORWARD.test(line) || !/(占|佔|約為|約當|達營收)/.test(line)) continue;
    const m = /(\d+(?:\.\d+)?)\s*[％%]/.exec(line);
    if (m) return { key: "rnd_ratio", value: `${m[1]}%`, source: line };
  }
  return null;
}

/** Patents held or granted in total: the count after 累計 / 累積 / 總數 / 已達 / 取得. */
export function patents(lines: readonly string[]): KeyFigure | null {
  for (const line of lines) {
    if (!line.includes("專利") || FORWARD.test(line)) continue;
    const all = [...line.matchAll(/(?:累計|累積|總數|已達|取得)[^，。；\d]*?([\d,]+)\s*(件|項)/g)];
    const m = all[all.length - 1];
    if (m) return { key: "patents", value: `${m[1]} ${m[2]}`, source: line };
  }
  return null;
}

/** Every key figure found in the 研發擴產 statements, in display order. */
export function keyFigures(outlook: Record<string, readonly string[] | undefined>): KeyFigure[] {
  const lines = Object.values(outlook).flatMap((v) => v ?? []);
  return [rndRatio(lines), patents(lines)].filter((f): f is KeyFigure => f !== null);
}
