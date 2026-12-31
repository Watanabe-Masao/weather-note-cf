// 言葉：降水確率が N% だった予報で、これまで実際に降った割合（状態 shared/claims/popMeans.ts）。過去の数だけを過去の形で言い、この日に降るかは言わない。
// 気象庁の確率を「外れ」「高すぎ」とは言わない（確率は県・区域、数えたのは高知の 1 地点）。
import type { Percent, PopMeans } from "../claims/popMeans";
import { type Said, say, sayNumber } from "../said";

type Counted = Extract<PopMeans, { kind: "ok" }>;

const rangeSaid = (r: Percent): Said => (r.form === "one" ? say`${sayNumber(r.v, 0)}%` : say`${sayNumber(r.lo, 0)}〜${sayNumber(r.hi, 0)}%`);

export const popMeansHeadSaid = (m: Counted): Said => say`降水確率${rangeSaid(m.band)}の予報で、実際に1mm以上降った割合`;
export const popMeansAnswerSaid = (m: Counted): Said => rangeSaid(m.wet);
/** 誰の数か・いつの何回か・幅は何か・何で変わるか。2 つの期間が同じ割合なら、幅の説明は言わない。 */
export const popMeansSourceSaid = (m: Counted): Said =>
  m.wet.form === "one"
    ? say`Weather Note の集計（高知、2021年11月〜2026年10月の予報${sayNumber(m.issues, 0)}回、1〜7日前をまとめた数）。季節や、何日前の予報かで変わります。`
    : say`Weather Note の集計（高知、2021年11月〜2026年10月の予報${sayNumber(m.issues, 0)}回、1〜7日前をまとめた数）。幅は、期間を前半と後半に分けたときの2つの値。季節や、何日前の予報かでも変わります。`;
