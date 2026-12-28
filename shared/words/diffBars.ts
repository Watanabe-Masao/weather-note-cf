// 言葉：ひと目の気温の差の棒と日の値の棒の、図の説明・何の値か・差が出せないわけ。状態（shared/claims/diffBars.ts）の名前から選ぶだけで、数えない・比べない。
import type { BarBasis, BarValue, GapLink, HereDay, NoGap, OutlookRows } from "../claims/diffBars";
import type { TempKey } from "../claims/dayTile";
import { type Said, say, sayNumber } from "../said";
import { tempHeadSaid } from "./dayTile";

const HERE: Readonly<Record<HereDay["name"], Said>> = { today: say`今日`, day: say`この日`, soFar: say`今日ここまで` };
const itemSaid = (key: TempKey): Said => tempHeadSaid({ key, as: "plain" });
const NO_GAP: Readonly<Record<NoGap, Said>> = {
  wait: say`観測待ち`,
  none: say`値が無い`,
  refused: say`比べない`,
  range: say`向きが決まらない`,
  noSelf: say`この日の値が無い`,
  insufficient: say`資料不足`,
};

export const hereSaid = (h: HereDay): Said => (h.outlook ? say`${HERE[h.name]}（予報）` : HERE[h.name]);
/** 差が出せないわけ。 */
export const noGapSaid = (why: NoGap): Said => NO_GAP[why];
export const degreesSaid = (v: BarValue): Said => sayNumber(v.v, v.digits, "℃");

export function basisSaid(b: BarBasis): Said {
  switch (b.kind) {
    case "upTo":
      return say`${b.T}時まで`;
    case "forecast":
      return say`予報`;
    case "bothForecast":
      return say`予報どうし`;
    case "dayMax":
      return say`日の最高`;
    case "item":
      return itemSaid(b.key);
  }
}
export const barValueSaid = ({ v, digits, mark }: BarValue): Said => {
  const number = sayNumber(v, digits);
  return mark === "atLeast" ? say`${number}以上` : mark === "insufficient" ? say`${number}]` : number;
};
/** 値が無いことを言う所（読み上げ）の値。 */
export const valueOrNoneSaid = (v: BarValue | null): Said => (v ? barValueSaid(v) : say`値なし`);
/** 何の値かと、その値（「14時まで 18.2」）。 */
export const basisValueSaid = (b: BarBasis, v: BarValue | null): Said => (v ? say`${basisSaid(b)} ${barValueSaid(v)}` : basisSaid(b));
/** 予報どうしで比べた行には、比べた見ている日の予報の値も書く（「予報 8.0（今日の予報 6.0）」）。 */
export const versusOutlookSaid = (basis: Said, here: HereDay, outlook: BarValue): Said => say`${basis}（${hereSaid(here)}の予報 ${barValueSaid(outlook)}）`;

/** 差の言葉の前（「今日より 」「今日の予報と」）。 */
export function gapHeadSaid(here: HereDay, side: "value" | "outlook", link: GapLink): Said {
  const base = side === "outlook" ? say`${hereSaid(here)}の予報` : hereSaid(here);
  switch (link) {
    case "level":
      return say`${base}と`;
    case "apart":
      return say`${base}より `;
  }
}

/** 最高の差の棒の説明。T は、昨日・先週と何時までの最高どうしで比べるか（時刻で切らないときは null）。 */
export function nearCaptionSaid(here: HereDay, T: number | null): Said {
  const name = hereSaid(here);
  const past = T === null ? say`` : say`昨日・先週とは${T}時までの最高どうし、`;
  return say`真ん中の線が${name}。左は${name}より低い日、右は高い日。${past}明日とは予報どうし（斜線）`;
}
/** 予報の行の描き方の説明（予報どうしの組だけ・予報の行がある・無い）。 */
const OUTLOOK_TAIL: Readonly<Record<OutlookRows, Said>> = { paired: say`。明日とは予報どうし（斜線）`, some: say`。予報は斜線`, none: say`` };
/** 最低・平均の差の棒の説明。rest は、今日ここまでの値に添える「このあと」の一言。 */
export function dayCaptionSaid(here: HereDay, key: TempKey, outlook: OutlookRows, rest: Said | null): Said {
  const lines = say`真ん中の線が${hereSaid(here)}の${itemSaid(key)}。左は低い日、右は高い日`;
  const full = say`${lines}${OUTLOOK_TAIL[outlook]}`;
  return rest ? say`${full}。${rest}` : full;
}
/** 読み上げの初め（「今日（予報）の最低 8.0」）。 */
export const hereValueSaid = (here: HereDay, key: TempKey, v: BarValue | null): Said => say`${hereSaid(here)}の${itemSaid(key)} ${valueOrNoneSaid(v)}`;
