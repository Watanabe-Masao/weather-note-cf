// 言葉：1 日の概要の札の見出しと根拠の行。状態（shared/claims/dayTile.ts）の名前から選ぶだけで、数えない・比べない。
import type { DayRainSeen, DayStorm, MainWind, TempHead } from "../claims/dayTile";
import { type Said, say, sayNumber } from "../said";
import { windDirNameOf } from "../wordNames";

const TEMP_NAME: Readonly<Record<TempHead["key"], Said>> = { max: say`最高`, min: say`最低`, temp: say`平均`, rain: say`降水` };
/** 値の見出し（ひと目の札と、比べのまとめの行）。 */
export function tempHeadSaid({ key, as }: TempHead): Said {
  const name = TEMP_NAME[key];
  return as === "soFar" ? say`ここまでの${name}` : as === "outlook" ? say`${name}の見込み` : name;
}

/** 見出しを主語にした添え書き（「ここまでの最低は、…」）。 */
export const headNoteSaid = (head: TempHead, note: Said): Said => say`${tempHeadSaid(head)}は、${note}`;
/**
 * 1 行に畳んだまとめの、2 つの値の見出し。そろって「ここまで」なら 1 回だけ言う（「ここまでの 最高/最低」）。
 * そろって「見込み」のときの切れ目（「最 高の見込み/低の見込み」）は前からの形のまま（2026-12-24 に見つけた。直すかは渡辺さんに聞いてから）。
 */
export function headPairSaid(a: TempHead, b: TempHead): Said {
  if (a.key === "max" && b.key === "min" && a.as === b.as) {
    if (a.as === "soFar") return say`ここまでの 最高/最低`;
    if (a.as === "outlook") return say`最 高の見込み/低の見込み`;
  }
  return say`${tempHeadSaid(a)}/${tempHeadSaid(b)}`;
}

/** この 1 か月の最低〜最高（表示の桁、全体レビュー D-07）。 */
export const monthSpanSaid = ({ lo, hi }: { lo: number; hi: number }): Said => say`この1か月 ${sayNumber(lo, 1)}〜${sayNumber(hi, 1)}℃`;
/** この日の値を、この 1 か月の幅の中に置いて見せるとき。 */
export const inMonthSpanSaid = (span: { lo: number; hi: number }): Said => say`${monthSpanSaid(span)} の中`;

/** 雨の札の言葉。「雨なし」は実績で気象庁の表が「--」（品質 none）のときだけ（DS-10、#1011）。 */
export const dayRainSaid = (r: DayRainSeen): Said | null => (r === null ? null : r === "seen" ? say`雨あり` : say`雨なし`);

/** 日照の札：昼の長さに対する割合。 */
export const sunShareSaid = (percent: number): Said => say`昼の ${sayNumber(percent, 0)}%`;
/** 風の札：いちばん多い風向。 */
export const mainWindSaid = ({ dir }: MainWind): Said => say`主に${windDirNameOf(dir)}`;
/** 空気の札：見通しの最小（km）。値が無いときは名前だけで、わけは画面が続けて出す。 */
export const visibilityMinSaid = (km: number | null): Said => (km === null ? say`見通しの最小 ` : say`見通しの最小 ${sayNumber(km, 1)} km`);
/** 比べのまとめの「主な風向」の行。いちばん多い向きが決まらなければ null を渡す。 */
export const windRowSaid = (main: MainWind | null): Said => (main ? say`${windDirNameOf(main.dir)}` : say`定まらない`);
const STORM_NAME: Readonly<Record<DayStorm["level"], Said>> = { strong: say`強風`, storm: say`暴風` };
/** 強風・暴風の日の印。予報の日は「見込み」。 */
export const stormSaid = ({ level, outlook }: DayStorm): Said => (outlook ? say`${STORM_NAME[level]}の見込み` : STORM_NAME[level]);
