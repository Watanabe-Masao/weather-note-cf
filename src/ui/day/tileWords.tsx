// 概要の札の言葉（1日の概要の札 GlanceTiles と、骨組みをそろえた札 DayTiles が同じ物を読む）。値と言い方は主張から（shared/claims/day.ts・src/claimWords.ts）。
import type { ReactNode } from "react";
import { dayRainSeen, type TempKey, tempHeadOf } from "../../../shared/claims/dayTile";
import type { Claim } from "../../../shared/claims/types";
import { formatNumber } from "../../../shared/numbers";
import type { WeatherRow } from "../../../shared/types";
import { dayRainSaid, tempHeadSaid } from "../../../shared/words/dayTile";
import { claimUnitInText, claimValueText } from "../../claimWords";
import { SaidText } from "../SaidText";

export { dayStormOf, sunShareOf } from "../../../shared/claims/dayTile";
export { inMonthSpanSaid, mainWindSaid, monthSpanSaid, stormSaid, sunShareSaid, visibilityMinSaid } from "../../../shared/words/dayTile";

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

/** 気温の欄の見出し（「ここまでの最高」「最高の見込み」「最高」。決め方は shared/claims/dayTile.ts）。 */
export const tempHead = (row: WeatherRow, station: string, date: string, today: string, k: TempKey): ReactNode => <SaidText said={tempHeadSaid(tempHeadOf(row, station, date, today, k))} />;
/** 気温の値の名前（最高・最低・平均）。 */
export const tempNameText = (key: TempKey): ReactNode => <SaidText said={tempHeadSaid({ key, as: "plain" })} />;
/** 雨の札の言葉（「雨あり」「雨なし」）。言わないときは null。 */
export const rainSeen = (c: Claim): ReactNode => {
  const said = dayRainSaid(dayRainSeen(c));
  return said && <SaidText said={said} />;
};
