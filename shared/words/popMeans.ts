// 言葉：週間予報の降水確率が N% だったとき、これまで高知で実際に降った割合（状態 shared/claims/popMeans.ts）。過去の数だけを過去の形で言い、この日に降るかは言わない。
// 気象庁の確率を「外れ」「高すぎ」とは言わない（確率は県、数えたのは高知の 1 地点）。
import type { Percent, PopMeans } from "../claims/popMeans";
import type { SeasonName } from "../seasonCalendar";
import { type Said, say, sayNumber } from "../said";

type Counted = Extract<PopMeans, { kind: "ok" }>;

const rangeSaid = (r: Percent): Said => (r.form === "one" ? say`${sayNumber(r.v, 0)}%` : say`${sayNumber(r.lo, 0)}〜${sayNumber(r.hi, 0)}%`);
const SEASON: Record<SeasonName, Said> = { 冬: say`冬（12〜2月）`, 春: say`春（3〜5月）`, 夏: say`夏（6〜8月）`, 秋: say`秋（9〜11月）` };

export const popMeansHeadSaid = (m: Counted): Said => say`週間予報の降水確率が${rangeSaid(m.band)}のとき、高知で実際に1mm以上降った割合`;
export const popMeansAnswerSaid = (m: Counted): Said => rangeSaid(m.wet);
/** その日の季節だけの割合。季節で差があると言えた確率だけ。 */
export const popMeansSeasonSaid = (m: Counted): Said | null => m.season && say`${SEASON[m.season.name]}だけで数えると ${rangeSaid(m.season.wet)}`;
/** 誰の数か・いつの何回か・幅は何か・何で変わるか。どの割合も 1 つの数なら、幅の説明は言わない。 */
export const popMeansSourceSaid = (m: Counted): Said => {
  const from = say`Weather Note の集計（2021年11月〜2026年10月の予報${sayNumber(m.issues, 0)}回、${sayNumber(m.days, 0)}日分。2〜7日前をまとめた数）。`;
  const vary = m.season ? say`何日前の予報かでも変わります。` : say`季節や、何日前の予報かで変わります。`;
  const ranged = m.wet.form === "range" || m.season?.wet.form === "range";
  return ranged ? say`${from}幅は、期間を前半と後半に分けたときの2つの値。${vary}` : say`${from}${vary}`;
};
