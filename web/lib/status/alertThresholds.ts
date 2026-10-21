// Background colour of the 大盤漲跌歷史位置 box, from the absolute daily change of the TAIEX.
// The colour only marks how large today's move is; it is not a buy or sell signal.
export const ALERT_THRESHOLDS = {
  yellow: 0.02, // TODO: 待確認，暫定 2%
  red: 0.03,
};

export type MoveAlert = "green" | "yellow" | "red";

/** `changePct` is a fraction (-0.011 = -1.1%); null when there is no daily change. */
export function dailyMoveAlert(
  changePct: number | null | undefined,
  thresholds = ALERT_THRESHOLDS,
): MoveAlert | null {
  if (changePct === null || changePct === undefined || Number.isNaN(changePct)) return null;
  const size = Math.abs(changePct);
  if (size > thresholds.red) return "red";
  if (size > thresholds.yellow) return "yellow";
  return "green";
}
