// 最初に登録する言葉：1 mm 以上の雨が無い日の続き（言葉の成立条件の共通仕様 第 3 版 10.1・10.2）。画面にはつながない。
// 主張：streak.dryDays（agg.streak@1）の Finding と、呼んだ引数（地点・期間）。Finding は地点と期間を持たないので、組で受ける（W2-02）。
// 今日の雨の主張は無いので、今を言わず「昨日まで」と範囲を言う（W2-01）。「雨が無い」「雨なし」とは言わない（1 mm 未満の日も数える、WT-13）。
// R4-03（12/18 外部レビュー R4）：呼ぶ側が書いた意味の名前だけを信じない。主張そのものの変数・閾値・向き（params）を照らす。
// R4-05（同、渡辺さん「成立する事実は表示し、必要に応じて確定前と添える」）：数えた日（続きの頭から昨日まで）に確定前（速報）の日があれば、
//   同じ言葉に「（速報値を含む）」と添える（observedProvisional）。確定前の日は入口の facts.provisional から（呼ぶ側の申告にしない）。
import { addDays } from "../dates";
import { type Said, sayDate } from "../said";
import type { StreakInput } from "../claims/rainDry";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type { StreakInput };

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const n = (i: StreakInput) => num(i.finding.claim.n);
const most = (i: StreakInput) => num(i.finding.claim.most);
const unknownDays = (i: StreakInput) => num(i.finding.claim.unknownDays);
const hasEdge = (i: StreakInput) => typeof i.finding.claim.edge === "string";

// 照らし（4 章）：どの言い分けにも共通の条件。
const SAME: Condition<StreakInput>[] = [
  { id: "meaning", says: "主張は 1 mm 以上の雨が無い日の続き（streak.dryDays、agg.streak@1）", risks: ["K15"], evaluate: (i) => yes(i.meaning === "streak.dryDays" && i.finding.op === "agg.streak@1") },
  { id: "frame.toBase", says: "期間の終わり（含まない）が基準日。今日は数えない", risks: ["K07", "K06"], evaluate: (i, c) => yes(i.frame.to === c.baseDate) },
  { id: "end.yesterday", says: "続きの終わりの日が基準日の前の日（昨日）", risks: ["K07"], evaluate: (i, c) => yes(i.finding.subject.to === addDays(c.baseDate, -1)) },
  { id: "n.positive", says: "確かめた続きが 1 日以上（下限 0 を言わない）", risks: ["K05"], evaluate: (i) => (n(i) == null ? "unknown" : yes(n(i)! >= 1)) },
];
// R4-11（12/18 外部レビュー R4）：確定・範囲・少なくともは、主張の保証の印（lower・upper）から決める。中身（edge・unknownDays・most）は
// 印と食い違わないかを照らすだけで、食い違えば不明（その主張では言わない）。印：確定＝印なし、範囲＝lower n と upper most、少なくとも＝lower n だけ。
const marked = (i: StreakInput, side: "lower" | "upper", k: string) => (i.finding[side] ?? []).includes(k);
type Shape = "exact" | "range" | "open";
const shapeByMarks = (i: StreakInput): Shape | null =>
  !marked(i, "lower", "n") && !marked(i, "upper", "most") ? "exact" : marked(i, "lower", "n") && marked(i, "upper", "most") ? "range" : marked(i, "lower", "n") ? "open" : null;
const shapeByContent = (i: StreakInput): Shape | null =>
  unknownDays(i) == null ? null : !hasEdge(i) ? "open" : unknownDays(i) === 0 ? "exact" : most(i) != null ? "range" : null;
const shaped = (want: Shape) => (i: StreakInput): Verdict => {
  const m = shapeByMarks(i);
  if (m == null || m !== shapeByContent(i)) return "unknown";
  return yes(m === want);
};
const EXACT: Condition<StreakInput> = { id: "exact", says: "保証の印が確定（lower・upper が無い）。始まりの前の日（1 mm 以上の日）が確かで、間に分からない日が無い", risks: ["K04", "K05"], evaluate: shaped("exact") };
const CLAIM: Condition<StreakInput>[] = [
  { id: "var.rain", says: "主張の変数が日の雨（day.rain）", risks: ["K15"], evaluate: (i) => yes(i.finding.var.id === "day.rain") },
  { id: "params.atLeast", says: "主張の閾値が文の 1 mm と同じ（params.atLeast が 1）", risks: ["K15", "K02"], evaluate: (i) => yes(i.finding.params.atLeast === 1) },
  { id: "params.meets", says: "数えたのは閾値に満たない日（params.meets が 0）。雨の日の続きを雨の無い日の続きと言わない", risks: ["K15", "K10"], evaluate: (i) => yes(i.finding.params.meets === 0) },
];
const RANGE: Condition<StreakInput> = { id: "range", says: "保証の印が範囲（lower n・upper most）。始まりの前の日は確かだが、間に分からない日がある", risks: ["K04", "K05"], evaluate: shaped("range") };
const OPEN: Condition<StreakInput> = { id: "open", says: "保証の印が下限だけ（lower n）。期間の頭まで続いている（始まりの前の日を確かめていない）", risks: ["K04", "K16"], evaluate: shaped("open") };

// 予報の行は agg.streak が分からない日にする（R4-06）ので、使った値は観測だけ。系列の出どころが観測でなければ言い方を持たない（断る）。
// 数えた日：edge があれば edge の日（最後に確かに 1 mm 以上だった日。文の始まりを決める）から、無ければ期間の頭から、続きの終わりの日まで。そこに確定前の日があれば速報の言い方（R4-05）。
const counted = (i: StreakInput, d: string) => d <= i.finding.subject.to && (typeof i.finding.claim.edge === "string" ? d >= i.finding.claim.edge : d >= i.frame.from);
const formOf = (i: StreakInput): FormKey | null => (i.finding.var.origin !== "obs" ? null : i.provisional.some((d) => counted(i, d)) ? "observedProvisional" : "observed");
const PROV = "（速報値を含む）";
const forms = (t: string) => ({ observed: t, observedProvisional: `${t}${PROV}` });
const evidence = (i: StreakInput) => [`${i.meaning}@${i.where}:${i.frame.from}..${i.frame.to}`];
const rule = (r: Omit<WordRule<StreakInput>, "version" | "mainIndicator" | "formOf" | "evidence" | "tests">): WordRule<StreakInput> => ({
  version: 1,
  mainIndicator: "day.rain",
  formOf,
  evidence,
  tests: ["test/words/rainDry.test.ts"],
  ...r,
});

export const RAIN_DRY: readonly WordRule<StreakInput>[] = [
  // 10.1 続いた日数
  rule({ id: "rain.dry.streak.fixed", conditions: [...SAME, ...CLAIM, EXACT], fallbackIds: [], forms: forms("昨日まで、1 mm 以上の雨が無い日が {n} 日続いています"), bind: (i) => ({ n: n(i)! }) }),
  rule({ id: "rain.dry.streak.range", conditions: [...SAME, ...CLAIM, RANGE], fallbackIds: [], forms: forms("昨日まで、1 mm 以上の雨が無い日は {n}〜{most} 日続いています"), bind: (i) => ({ n: n(i)!, most: most(i)! }) }),
  rule({ id: "rain.dry.streak.atLeast", conditions: [...SAME, ...CLAIM, OPEN], fallbackIds: [], forms: forms("昨日まで、1 mm 以上の雨が無い日が少なくとも {n} 日続いています"), bind: (i) => ({ n: n(i)! }) }),
  // 10.2 最後に雨が降った日。何日前は暦の日数（基準日 − 終わりの日 ＋ n〜most）。終わりの日は昨日なので n＋1〜most＋1。
  rule({ id: "rain.dry.lastRain.fixed", conditions: [...SAME, ...CLAIM, EXACT], fallbackIds: [], forms: forms("昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {ago} 日前（{date}）です"), bind: (i, c) => ({ ago: n(i)! + 1, date: sayDate(addDays(c.baseDate, -(n(i)! + 1))) }) }),
  rule({ id: "rain.dry.lastRain.range", conditions: [...SAME, ...CLAIM, RANGE], fallbackIds: [], forms: forms("昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {lo}〜{hi} 日前です"), bind: (i) => ({ lo: n(i)! + 1, hi: most(i)! + 1 }) }),
  // 期間の頭まで続くときは、最後の雨の日を言わない（WT-15）。
  rule({ id: "rain.dry.unseen.atLeast", conditions: [...SAME, ...CLAIM, OPEN], fallbackIds: [], forms: forms("昨日まで少なくとも {n} 日間、1 mm 以上の雨は確かめられていません"), bind: (i) => ({ n: n(i)! }) }),
];
// R4-15：確定・範囲・少なくともは縮退でなく、互いに排他の言い分け（印で 1 つに決まる）。縮退の並び（fallbackIds）には入れず、
// 並べて最初に成り立ったものを選ぶ（sayOneOf）。並びの中で 2 つ以上が同時に成り立たないことは試験で照らす。
export const RAIN_DRY_STREAK = ["rain.dry.streak.fixed", "rain.dry.streak.range", "rain.dry.streak.atLeast"] as const;
export const RAIN_DRY_LAST = ["rain.dry.lastRain.fixed", "rain.dry.lastRain.range", "rain.dry.unseen.atLeast"] as const;
export const RAIN_DRY_BY_ID: ReadonlyMap<string, WordRule<StreakInput>> = new Map(RAIN_DRY.map((r) => [r.id, r]));

/**
 * 札に出す日数の下限（12/19 渡辺さん 決定、案 widget-types/前後の日と比べて_伝えたいことと形_案 A）：言葉の種類＝言う価値の境目（事実の判定ではない）。
 * 1〜2 日の続きは「おととい降った」と同じ話なので、札にしない（言葉そのものは成り立つ）。範囲・少なくともは下の端 n で照らす。
 * 12/18 の「1 日続いています」もいったん出す、を変えた。
 */
export const RAIN_DRY_CARD_FROM = 3;
export const rainDryCardShown = (r: { kind: string; bindings?: Record<string, string | number> }): boolean =>
  r.kind === "accepted" && typeof r.bindings?.n === "number" && r.bindings.n >= RAIN_DRY_CARD_FROM;

/** Worker の札の文：1 mm 以上の雨が無い日の続き。 */
export const rainDrySaid = (s: Stated<OnDay<StreakInput>>): Said | null => sayState(RAIN_DRY_STREAK, RAIN_DRY_BY_ID, s);

/** Worker の札の文：最後に 1 mm 以上の雨が降った日。 */
export const rainDryLastSaid = (s: Stated<OnDay<StreakInput>>): Said | null => sayState(RAIN_DRY_LAST, RAIN_DRY_BY_ID, s);
