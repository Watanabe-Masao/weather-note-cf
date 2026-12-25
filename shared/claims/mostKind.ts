// 状態：いちばん多かった天気（12/22 型×要素の表の「最多」）。材料は shared/dayKinds.ts の日数（tallyKinds）だけ。言葉は shared/words/mostKind.ts。
// 決まり（12/20 の案、外部レビュー CNT のあとの順）：
// - 同じ数で並んだら「いちばん」を 1 つに決めず、並んだ種類を全部返す。
// - 分からない日があるときは、1 位と 2 位の差が分からない日の数より大きいとき（分からない日が全部 2 位だったとしても抜かれない）だけ確かとする。
// - 期間が MOST_MIN_DAYS 日より短ければ言わない（4 つの種類から選ぶ「いちばん」は、数日ではたまたまで決まる）。
import { DAY_KINDS, type DayKind, type KindTally } from "../dayKinds";

/** 「いちばん多かった」と言う期間の下限（ここだけで変える）。 */
export const MOST_MIN_DAYS = 7;

export interface MostKindInput {
  where: string;
  from: string;
  to: string;
  tally: KindTally;
}

export interface MostKindNow {
  /** 日数が整っているか（種類の日数の和 + 分からない日 = 期間の日数）。 */
  sane: boolean;
  /** 期間が MOST_MIN_DAYS 日以上で、いちばんの種類が 1 日以上あるか。 */
  long: boolean;
  /** 分からない日：無い・あるが 1 位は抜かれない・あって 1 位が決まらない。 */
  unknown: "none" | "safe" | "open";
  /** いちばんの数の種類（並びは DAY_KINDS の順）と、その日数。 */
  tops: readonly [DayKind, ...DayKind[]];
  n: number;
  /** いちばんの種類が 1 つか、並んだか。 */
  lead: "one" | "tie";
}
export type MostKindState = MostKindInput & { readonly now: MostKindNow };

export function mostKindStateOf(i: MostKindInput): MostKindState {
  const { counts, unknownDays, expected } = i.tally;
  const [top, next] = [...DAY_KINDS].sort((a, b) => counts[b] - counts[a]) as [DayKind, DayKind];
  const n = counts[top];
  const lead = n - counts[next];
  const known = DAY_KINDS.reduce((s, k) => s + counts[k], 0);
  return {
    ...i,
    now: {
      sane: known + unknownDays === expected && unknownDays >= 0 && DAY_KINDS.every((k) => counts[k] >= 0),
      long: expected >= MOST_MIN_DAYS && n >= 1,
      unknown: unknownDays === 0 ? "none" : lead > unknownDays ? "safe" : "open",
      tops: [top, ...DAY_KINDS.filter((k) => k !== top && counts[k] === n)],
      n,
      lead: lead > 0 ? "one" : "tie",
    },
  };
}
