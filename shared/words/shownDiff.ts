// 言葉：画面に見せる差の書き方（符号・矢印）。状態（shared/claims/shownDiff.ts）の名前から選ぶだけで、数えない・比べない。
// 表は符号（+2.7・−0.2・±0.0）、札は矢印（↑ 2.7・↓ 0.2・＝、12/18 渡辺さん）。どちらも同じ状態から作るので、向きが食い違わない。
import type { DiffWay, ShownDiff } from "../claims/shownDiff";
import { type Said, say, sayNumber } from "../said";

/** 1 つの差の書き方。 */
export interface DiffSaid {
  /** 表の書き方（「+7.9以上」）。 */
  signed: Said;
  /** 表の書き方を、数と「以上・以下」に分けた物（「以上・以下」を小さく書く所、12/10 渡辺さん A）。 */
  head: Said;
  bound: Said | null;
  /** 札の書き方（「↑ 7.9以上」）。 */
  arrow: Said;
}
/** 向きだけを言う言葉の組。 */
export type DiffScale = "length" | "size";

const wayWord = (scale: DiffScale, way: DiffWay): Said => (scale === "length" ? (way === "more" ? say`長い` : say`短い`) : way === "more" ? say`大きい` : say`小さい`);
const same = (said: Said): DiffSaid => ({ signed: said, head: said, bound: null, arrow: said });

/** 差を書かないときは null。 */
export function diffSaid(d: ShownDiff, scale: DiffScale): DiffSaid | null {
  switch (d.kind) {
    case "none":
      return null;
    case "apart":
      return same(say`比べられない`);
    case "bothCapped":
      return same(say`不明`);
    case "wayOnly":
      return same(say`${wayWord(scale, d.way)}（差は不明）`);
    case "same":
      return { ...same(say`±${sayNumber(0, d.digits)}`), arrow: say`＝` };
    case "differs": {
      const by = sayNumber(d.by, d.digits);
      return { ...same(d.way === "more" ? say`+${by}` : say`−${by}`), arrow: d.way === "more" ? say`↑ ${by}` : say`↓ ${by}` };
    }
    case "atLeast": {
      const by = sayNumber(d.by, d.digits);
      const bound = d.way === "more" ? say`以上` : say`以下`;
      const head = d.way === "more" ? say`+${by}` : say`−${by}`;
      return { signed: say`${head}${bound}`, head, bound, arrow: d.way === "more" ? say`↑ ${by}${bound}` : say`↓ ${by}${bound}` };
    }
  }
}

/** 項目の上限で止まった値（視程の「20以上」）。文字で返す：受け取る表の欄が文字のため。 */
export const cappedText = (cap: number): string => `${cap}以上`;
/** 時刻の差（分）：「+7分」「−3分」「±0」。差を書かないときは null。 */
export const minutesDiffSaid = (d: ShownDiff): Said | null =>
  d.kind === "same" ? say`±0` : d.kind === "differs" ? (d.way === "more" ? say`+${sayNumber(d.by, 0)}分` : say`−${sayNumber(d.by, 0)}分`) : null;
/** 幅どうしの差（「幅 +0.4」）。 */
export const spanDiffSaid = (diff: DiffSaid): Said => say`幅 ${diff.signed}`;
/** ちょうどよい範囲の中か外か（「範囲内」「外 +1.2」）。外なら、いちばん近い端からの差（作れなければ null）を渡す。 */
export const comfortPlaceSaid = (place: "inside" | DiffSaid | null): Said => (place === "inside" ? say`範囲内` : place ? say`外 ${place.signed}` : say`外 —`);
/** 日をそろえて比べた差。両側に値のある日が欠けたときだけ、比べた日数を添える（「+10.0（27日で）」「+10.0（364日と2/29で）」）。 */
export const pairedDiffSaid = (diff: DiffSaid, short: { days: number; leap: boolean } | null): Said =>
  short === null ? diff.signed : short.leap ? say`${diff.signed}（${short.days}日と2/29で）` : say`${diff.signed}（${short.days}日で）`;
/** 割合どうしの差（「+12%」）。 */
export const shareDiffSaid = (diff: DiffSaid): Said => say`${diff.signed}%`;
