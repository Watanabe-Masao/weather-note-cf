// 曜日のページ（src/ui/MonthReview.tsx の WeekDetail）の値。12/12 に WeekDetail.value から移した（移すだけ、P6 の前）。
import type { WeatherRow } from "../shared/types";
import { meets, TH } from "../shared/weatherThresholds";
import { num } from "./design/format";
import { mean, sum } from "./monthMath";

export type WeekMeasure = "max" | "min" | "rainDays" | "rain" | "sun" | "sunnyDays" | "warmNoon";

/**
 * 曜日のページの 1 つの曜日（またはまとめた曜日）の値（P6 の前、移すだけ：12/12）。rows はその曜日の日の行、levels は日中の肌感の段（warmNoon のときだけ）。
 * 【今の約束破り・既知の失敗】資料不足の値も平均・合計・日数に入れ、欠けた日を「雨の日でない日」と同じに数える（全体レビュー M-04、
 * test/data/week-value.test.ts）。直すのは次の PR（意味修正）。
 */
export function weekValue(measure: WeekMeasure, rows: readonly (WeatherRow | null)[], levels: readonly (number | null)[]): number | null {
  const v = (k: string) => rows.map((r) => num(r?.[k])).filter((x): x is number => x != null);
  switch (measure) {
    case "max":
      return mean(v("max"));
    case "min":
      return mean(v("min"));
    case "rainDays":
      return v("rain").filter((x) => meets(TH.rainDay, x)).length;
    case "rain":
      return sum(v("rain"));
    case "sun":
      return mean(v("sun"));
    case "sunnyDays":
      return v("sun").filter((x) => meets(TH.sunnyDay, x)).length;
    case "warmNoon":
      return levels.filter((l) => l != null && l >= 4).length;
  }
}
