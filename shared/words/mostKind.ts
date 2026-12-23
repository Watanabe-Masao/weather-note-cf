// いちばん多かった天気の言い方（12/22 型×要素の表の「最多」）。材料は shared/dayKinds.ts の日数（tallyKinds）だけ。
// 決まり（12/20 の案、外部レビュー CNT のあとの順）：
// - 同じ数で並んだら「いちばん」を 1 つに決めず、並んだ種類を全部言う。
// - 分からない日があるときは、1 位と 2 位の差が分からない日の数より大きいとき（分からない日が全部 2 位だったとしても抜かれない）だけ言う。
//   言うときは「少なくとも」と分からない日の数を添える。並びの差が足りなければ言わない。
// - 期間が MOST_MIN_DAYS 日より短ければ言わない（4 つの種類から選ぶ「いちばん」は、数日ではたまたまで決まる）。
import { DAY_KINDS, type DayKind, type KindTally } from "../dayKinds";
import { type Said, say } from "../said";
import { dayKindNameOf } from "../wordNames";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 「いちばん多かった」と言う期間の下限（ここだけで変える）。 */
export const MOST_MIN_DAYS = 7;

export interface MostKindInput {
  where: string;
  from: string;
  to: string;
  tally: KindTally;
}

/** 多い順（同じ数は DAY_KINDS の順）。 */
const ranked = (i: MostKindInput) => [...DAY_KINDS].sort((a, b) => i.tally.counts[b] - i.tally.counts[a]);
const first = (i: MostKindInput) => i.tally.counts[ranked(i)[0]!];
const second = (i: MostKindInput) => i.tally.counts[ranked(i)[1]!];
const tops = (i: MostKindInput): DayKind[] => DAY_KINDS.filter((k) => i.tally.counts[k] === first(i));
const known = (i: MostKindInput) => DAY_KINDS.reduce((s, k) => s + i.tally.counts[k], 0);

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<MostKindInput>;
const c = (id: string, says: string, risks: string[], f: (i: MostKindInput) => boolean): Cond => ({ id, says, risks, evaluate: (i) => yes(f(i)) });
const SANE = c("tally", "日数が整っている（種類の日数の和 + 分からない日 = 期間の日数）", ["K15"], (i) => known(i) + i.tally.unknownDays === i.tally.expected && DAY_KINDS.every((k) => i.tally.counts[k] >= 0));
const LONG = c("long", "期間が MOST_MIN_DAYS 日以上で、いちばんの種類が 1 日以上", ["K05"], (i) => i.tally.expected >= MOST_MIN_DAYS && first(i) >= 1);
const WHOLE = c("whole", "分からない日が無い", ["K04"], (i) => i.tally.unknownDays === 0);
const ONE = c("one", "いちばんの種類が 1 つ（2 位より多い）", ["K10"], (i) => first(i) > second(i));
const TIE = c("tie", "いちばんの数に 2 つ以上の種類が並ぶ", ["K10"], (i) => first(i) === second(i));
const SURE = c("sure", "分からない日があり、1 位と 2 位の差が分からない日の数より大きい（全部 2 位でも抜かれない）", ["K04", "K10"], (i) => i.tally.unknownDays > 0 && first(i) - second(i) > i.tally.unknownDays);

const formOf = (): FormKey => "observed";
const evidence = (i: MostKindInput) => [`dayKinds@${i.where}:${i.from}..${i.to}`];
/** 並んだ種類を「と」でつなぐ（晴れとくもり）。 */
const joined = ([k, ...more]: readonly DayKind[]): Said => (more.length ? say`${dayKindNameOf(k!)}と${joined(more)}` : say`${dayKindNameOf(k!)}`);
const bind = (i: MostKindInput) => ({ days: i.tally.expected, top: dayKindNameOf(ranked(i)[0]!), tops: joined(tops(i)), n: first(i), unknown: i.tally.unknownDays });
const rule = (id: string, conditions: Cond[], text: string): WordRule<MostKindInput> => ({
  version: 1,
  mainIndicator: "dayKinds.most",
  id,
  conditions: [SANE, LONG, ...conditions],
  forms: { observed: text },
  formOf,
  evidence,
  tests: ["test/words/most-kind.test.ts"],
  fallbackIds: [],
  bind,
});

/** 互いに排他の言い分け（sayOneOf で選ぶ）。成り立たなければ言わない。 */
export const MOST_KIND_WORDS: readonly WordRule<MostKindInput>[] = [
  rule("most.one", [WHOLE, ONE], "この{days}日間でいちばん多かったのは、{top}の日（{n}日）"),
  rule("most.tie", [WHOLE, TIE], "この{days}日間は、{tops}の日が同じ{n}日でいちばん多かった"),
  rule("most.atLeast", [SURE], "この{days}日間でいちばん多かったのは、{top}の日（少なくとも{n}日、{unknown}日は分からない）"),
];
export const MOST_KIND_BY_ID: ReadonlyMap<string, WordRule<MostKindInput>> = new Map(MOST_KIND_WORDS.map((r) => [r.id, r]));
export const MOST_KIND_MAIN: readonly string[] = MOST_KIND_WORDS.map((r) => r.id);
