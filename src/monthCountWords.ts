// 月の概要の日数の言葉と採否（12/21 外部レビュー CNT-R02・R03。src/ui/MonthReview.tsx の表・注・月のレポートが使う）。
import { TH } from "../shared/weatherThresholds";
import type { WeatherRow } from "../shared/types";

/**
 * 日数の呼び名（12/21 外部レビュー CNT-R03）：夏日・真夏日・冬日・雨の日・晴れの日は 1 日全体の値の言葉（気象庁の用語、晴れの日は日照の合計）。
 * 時間帯で絞ったとき（parts）は、選んだ時間帯の値で数えた日なので、用語を使わず線で言う（朝だけ 23℃ の日も、1 日では夏日でありうる）。
 * 線の値は shared/weatherThresholds.ts の TH から（ここに数を書かない）。
 */
export type CountName = "rainDays" | "hot25" | "hot30" | "frost" | "sunnyDays";
export const countName = (k: CountName, banded: boolean): string => {
  if (!banded) return { rainDays: "雨の日", hot25: "夏日", hot30: "真夏日", frost: "冬日", sunnyDays: "晴れの日" }[k];
  return {
    rainDays: `${TH.rainDay.value}mm以上の雨の日`,
    hot25: `${TH.summerDay.value}℃以上になった日`,
    hot30: `${TH.midsummerDay.value}℃以上になった日`,
    frost: `${TH.winterDay.value}℃を下回った日`,
    sunnyDays: `日照${TH.sunnyDay.value}時間以上の日`,
  }[k];
};
/** 日数の線の注（表の下）。時間帯で絞ったときは、選んだ時間帯の値で数えたことを言う。 */
export const countNote = (banded: boolean): string =>
  banded
    ? `日数は選んだ時間帯の値で数えています（1日全体の夏日・真夏日・雨の日とは別）。`
    : `雨の日は${TH.rainDay.value}mm以上、夏日は最高${TH.summerDay.value}℃以上、真夏日は${TH.midsummerDay.value}℃以上の日。`;
/** 予報の行のままの日は観測の数えに入れない（行の無い日と同じ。12/21 外部レビュー CNT-R02 の周り：台帳の数えは予報の行を「まだ」にする）。 */
export const observedRow = (r: WeatherRow | null): WeatherRow | null => (r?.type === "forecast" ? null : r);

