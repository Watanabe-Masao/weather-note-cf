// 日のグラフの差の 1 文（Chart.tsx の値の表のいちばん上の行）。試験できるよう .tsx から分けた。

import { censorOf } from "../../shared/wpe/vars";

/** 差を言う言葉（単位ごと）：気温は高い・低い、雨は多い・少ない（11/29）。 */
const MORE_LESS: Record<string, [string, string]> = {
  "℃": ["高い", "低い"],
  mm: ["多い", "少ない"],
  cm: ["多い", "少ない"],
  "%": ["高い", "低い"],
  "m/s": ["強い", "弱い"],
  h: ["長い", "短い"],
  hPa: ["高い", "低い"],
  km: ["長い", "短い"],
};

/**
 * 項目の上限（そこで止まる値＝「それ以上」）：取得元の打ち切りの仕様（shared/wpe/vars.ts の censorOf）から。
 * 視程は 20（20 km以上）。打ち切りの無い項目は undefined。
 */
export function atLeastCapOf(metricId: string): number | undefined {
  const cut = censorOf(`hour.${metricId}`);
  return cut?.bound === "atLeast" ? cut.at : undefined;
}

/**
 * 差の 1 文（11/29 渡辺さんの言葉の案）：値の表のいちばん上の行（気温なら最高）で言う。
 * 差は表に出す桁に丸めた値どうし。0 なら「どちらも」、片方が無ければ「確認できず」。見ている日が今日より先なら「見込み」。
 * `cap`（上限、視程の 20）を渡すと、上限の値は「それ以上」の下の端として扱う（時間ごとの visibilityDiff と同じ考え方）：
 * どちらも上限なら差は分からない、片方だけなら「少なくとも」。
 */
export function diffSentence(label: string, unit: string, a: number | null, b: number | null, digits: number, who: string, future: boolean, cap?: number): string | null {
  const words = MORE_LESS[unit];
  if (!words) return null;
  if (a == null && b == null) return null;
  if (a == null || b == null) return `${b == null ? `${who}の` : "この日の"}${label}を確認できず、差は出せません`;
  const capA = cap != null && a >= cap;
  const capB = cap != null && b >= cap;
  if (capA && capB) return `${label}はどちらも ${cap!.toFixed(digits)}${unit}以上で、差は分かりません`;
  const ar = Number((capA ? cap! : a).toFixed(digits));
  const br = Number((capB ? cap! : b).toFixed(digits));
  const d = Number((ar - br).toFixed(digits));
  const tail = future ? "見込み" : "";
  if (capA || capB) {
    // 上限の側は「それ以上」なので、差は少なくともこの大きさ（向きは上限の側が大きい）。
    const word = capA ? words[0] : words[1];
    if (d === 0) return `${label}は${who}と同じか${word}${tail}`;
    return `${label}は${who}より 少なくとも ${Math.abs(d).toFixed(digits)}${unit} ${word}${tail}`;
  }
  if (d === 0) return `${label}はどちらも ${ar.toFixed(digits)}${unit}`;
  return `${label}は${who}より ${Math.abs(d).toFixed(digits)}${unit} ${d > 0 ? words[0] : words[1]}${tail}`;
}
