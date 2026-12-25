// いちばん多かった天気の言い方（12/22 型×要素の表の「最多」）。数・線・並びは shared/claims/mostKind.ts が決め、ここは名前だけを読む。
// 分からない日があるときは「少なくとも」と分からない日の数を添える。並びの差が足りなければ言わない。
import type { MostKindNow, MostKindState } from "../claims/mostKind";
import { type Said, say } from "../said";
import { dayKindNameOf } from "../wordNames";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<MostKindState>;
const c = (id: string, says: string, risks: string[], f: (now: MostKindNow) => boolean): Cond => ({ id, says, risks, evaluate: (i) => yes(f(i.now)) });
const SANE = c("tally", "日数が整っている（種類の日数の和 + 分からない日 = 期間の日数）", ["K15"], (x) => x.sane);
const LONG = c("long", "期間が MOST_MIN_DAYS 日以上で、いちばんの種類が 1 日以上", ["K05"], (x) => x.long);
const WHOLE = c("whole", "分からない日が無い", ["K04"], (x) => x.unknown === "none");
const ONE = c("one", "いちばんの種類が 1 つ（2 位より多い）", ["K10"], (x) => x.lead === "one");
const TIE = c("tie", "いちばんの数に 2 つ以上の種類が並ぶ", ["K10"], (x) => x.lead === "tie");
const SURE = c("sure", "分からない日があり、1 位と 2 位の差が分からない日の数より大きい（全部 2 位でも抜かれない）", ["K04", "K10"], (x) => x.unknown === "safe");

const formOf = (): FormKey => "observed";
const evidence = (i: MostKindState) => [`dayKinds@${i.where}:${i.from}..${i.to}`];
/** 並んだ種類を「と」でつなぐ（晴れとくもり）。 */
const joined = ([k, ...more]: MostKindNow["tops"][number][]): Said => (more.length ? say`${dayKindNameOf(k!)}と${joined(more)}` : say`${dayKindNameOf(k!)}`);
const bind = (i: MostKindState) => ({ days: i.tally.expected, top: dayKindNameOf(i.now.tops[0]), tops: joined([...i.now.tops]), n: i.now.n, unknown: i.tally.unknownDays });
const rule = (id: string, conditions: Cond[], text: string): WordRule<MostKindState> => ({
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
export const MOST_KIND_WORDS: readonly WordRule<MostKindState>[] = [
  rule("most.one", [WHOLE, ONE], "この{days}日間でいちばん多かったのは、{top}の日（{n}日）"),
  rule("most.tie", [WHOLE, TIE], "この{days}日間は、{tops}の日が同じ{n}日でいちばん多かった"),
  rule("most.atLeast", [SURE], "この{days}日間でいちばん多かったのは、{top}の日（少なくとも{n}日、{unknown}日は分からない）"),
];
export const MOST_KIND_BY_ID: ReadonlyMap<string, WordRule<MostKindState>> = new Map(MOST_KIND_WORDS.map((r) => [r.id, r]));
export const MOST_KIND_MAIN: readonly string[] = MOST_KIND_WORDS.map((r) => r.id);
