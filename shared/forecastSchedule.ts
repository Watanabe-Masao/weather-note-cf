// 予報の定時の発表（日本時間の時）と、来ないと見なすまでの猶予。正本はここ 1 か所（Worker の「発表が届かない」の見張り
// worker/src/forecastWatch.ts と、続きの文の予報の古さ shared/claims/flowInput.ts が読む）。
// 測った（FH-04、電文 7 日）：府県天気予報 VPFD51 は 5・11・17 時、週間天気予報 VPFW50 は 11・17 時。臨時の発表（7・21 時など）は新しくなるだけ。

/** The regular issue times of each kind (JST hours of ReportDateTime; FH-04). */
export const FORECAST_SCHEDULE = {
  VPFD51: [5, 11, 17],
  VPFW50: [11, 17],
} as const;
/** How long after a scheduled issue time before its absence is told. */
export const FORECAST_GRACE_MS = 60 * 60_000;
