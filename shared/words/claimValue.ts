// 言葉：1 つの値の書き方（「少なくとも 12.4」「8.1℃以下」）と、今日ここまでの最高・最低の見出し。値の種類・印は src/claimWords.ts が主張から渡し、ここは比べない・数えない。
// どれも文字で返す：受け取る所（表の欄・見出しの部品）が文字をつなぐため。

/** 見せる 1 つの値。num は見せる桁に丸めた数の文字。lower は「それより上かもしれない」、upper は「それより下かもしれない」。 */
export interface ShownValue {
  num: string;
  lower: boolean;
  upper?: boolean;
  /** 資料不足（気象庁の表と同じ「]」を添える、DS-10）。 */
  insufficient: boolean;
  /** 値のすぐあとに書く単位。部品が別に描くときは空。 */
  unit: string;
}
/** 下限は「少なくとも 12.4」、上限は単位のあとに「以下」（「8.1℃以下」）。 */
export function valueText({ num, lower, upper, insufficient, unit }: ShownValue): string {
  const base = `${lower ? `少なくとも ${num}` : num}${insufficient ? "]" : ""}${unit}`;
  return upper ? `${base}以下` : base;
}

/** 「最高」を「今日ここまでの最高」に。 */
export const soFarName = (name: string): string => `今日ここまでの${name}`;
/** 1 日の画面の最高気温の見出し：「高知の最高気温」か「今日ここまでの最高気温」（「今日の今日ここまでの…」と重ねない。12/15 K2-06）。 */
export const dayMaxName = (place: string, soFar: boolean): string => (soFar ? soFarName("最高気温") : `${place}の最高気温`);
