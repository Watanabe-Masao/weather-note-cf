// 概要の札の言葉（1日の概要の札 GlanceTiles と、骨組みをそろえた札 DayTiles が同じ物を読む）。値と言い方は主張から（shared/claims/day.ts・src/claimWords.ts）。
import type { ReactNode } from "react";
import { dayValueClaim } from "../../../shared/claims/day";
import type { Claim } from "../../../shared/claims/types";
import { formatNumber } from "../../../shared/numbers";
import type { WeatherRow } from "../../../shared/types";
import { claimUnitInText, claimValueText, soFarLabel } from "../../claimWords";
import type { TempKey } from "../DayBars";

export const TEMP_NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };

/** 丸めた最小と最大が同じなら 1 つだけ（R-07：「1015〜1015」と言わない）。 */
export const rangeText = (lo: number, hi: number, digits: number) => (formatNumber(lo, digits) === formatNumber(hi, digits) ? formatNumber(lo, digits) : `${formatNumber(lo, digits)}〜${formatNumber(hi, digits)}`);

/**
 * 札の中の「値が無いわけ」の言い方。「判定できない」の 1 語は、初めての人には壊れて見えた（12/18 初見の予行）。
 * 札では「記録から値を確かめられません」と言う（意味は正本 shared/availability.ts の undetermined と同じ：まだ出ていないのか、
 * 観測していないのかを記録から決められない。欠測・取得失敗とは言わない）。ほかのわけはそのまま。
 */
export const plainWhy = (w: string) => (w === "判定できない" ? "記録から値を確かめられません" : w);

/** 上限（締めの前の速報の最低「8.1℃以下」）は単位ごと文字に書く。ほかは数と小さな「℃」。 */
export const tempText = (c: Claim): ReactNode =>
  claimUnitInText(c) ? (
    claimValueText(c, 1, "℃")
  ) : (
    <>
      {claimValueText(c, 1)}
      <i>℃</i>
    </>
  );

/**
 * 気温の欄の見出し（12/16 渡辺さん、案 A）：今日ここまでの観測は「ここまでの最高」。今日の札で予報の値は「最高の見込み」と言い、
 * 同じ札に並ぶ観測と見分ける（決定 ①：「見込み」は予報の値にだけ）。ほかの日の札はまるごと予報か実績なので、見出しはそのまま。
 */
export function tempHead(row: WeatherRow, station: string, date: string, today: string, k: TempKey): string {
  const c = k === "temp" ? null : dayValueClaim(row, station, k);
  if (c?.marks.soFar) return soFarLabel(c, TEMP_NAME[k]).replace("今日", "");
  const fc = date === today && (c ? c.guarantee === "forecast" : row.type === "forecast");
  return fc ? `${TEMP_NAME[k]}の見込み` : TEMP_NAME[k];
}
