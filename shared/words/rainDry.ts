// 最初に登録する言葉：1 mm 以上の雨が無い日の続き（言葉の成立条件の共通仕様 第 3 版 10.1・10.2）。画面にはつながない。
// 主張：streak.dryDays（agg.streak@1）の Finding と、呼んだ引数（地点・期間）。Finding は地点と期間を持たないので、組で受ける（W2-02）。
// 今日の雨の主張は無いので、今を言わず「昨日まで」と範囲を言う（W2-01）。「雨が無い」「雨なし」とは言わない（1 mm 未満の日も数える、WT-13）。
// R4-03（12/18 外部レビュー R4）：呼ぶ側が書いた意味の名前だけを信じない。主張そのものの変数・閾値・向き（params）を照らす。
// R4-05（同、渡辺さん「成立する事実は表示し、必要に応じて確定前と添える」）：数えた日（続きの頭から昨日まで）に確定前（速報）の日があれば、
//   同じ言葉に「（速報値を含む）」と添える（observedProvisional）。確定前の日は入口の facts.provisional から（呼ぶ側の申告にしない）。
import { addDays } from "../dates";
import type { Finding } from "../wpe/types";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 入口（aggregateOf）を呼んだときの引数と、返ってきた Finding。 */
export interface StreakInput {
  finding: Finding;
  meaning: string;
  where: string;
  frame: { from: string; to: string };
  /** 入口（aggregateOf）が返した facts.provisional：確定前（速報）の日。 */
  provisional: readonly string[];
}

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
const EXACT: Condition<StreakInput> = { id: "exact", says: "始まりの前の日（1 mm 以上の日）が確かで、間に分からない日が無い", risks: ["K04", "K05"], evaluate: (i) => (unknownDays(i) == null ? "unknown" : yes(hasEdge(i) && unknownDays(i) === 0)) };
// R4-03：主張の変数・閾値・向き。文の「1 mm」は atLeast と同じ数（閾値を替えた主張で同じ文を出さない）。
const CLAIM: Condition<StreakInput>[] = [
  { id: "var.rain", says: "主張の変数が日の雨（day.rain）", risks: ["K15"], evaluate: (i) => yes(i.finding.var.id === "day.rain") },
  { id: "params.atLeast", says: "主張の閾値が文の 1 mm と同じ（params.atLeast が 1）", risks: ["K15", "K02"], evaluate: (i) => yes(i.finding.params.atLeast === 1) },
  { id: "params.meets", says: "数えたのは閾値に満たない日（params.meets が 0）。雨の日の続きを雨の無い日の続きと言わない", risks: ["K15", "K10"], evaluate: (i) => yes(i.finding.params.meets === 0) },
];
const RANGE: Condition<StreakInput> = { id: "range", says: "始まりの前の日は確かだが、間に分からない日がある（n〜most の範囲）", risks: ["K04", "K05"], evaluate: (i) => (unknownDays(i) == null ? "unknown" : yes(hasEdge(i) && unknownDays(i)! >= 1 && most(i) != null)) };
const OPEN: Condition<StreakInput> = { id: "open", says: "期間の頭まで続いている（始まりの前の日を確かめていない）", risks: ["K04", "K16"], evaluate: (i) => yes(!hasEdge(i)) };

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
  rule({ id: "rain.dry.streak.fixed", conditions: [...SAME, ...CLAIM, EXACT], fallbackIds: ["rain.dry.streak.range"], forms: forms("昨日まで、1 mm 以上の雨が無い日が {n} 日続いています"), bind: (i) => ({ n: n(i)! }) }),
  rule({ id: "rain.dry.streak.range", conditions: [...SAME, ...CLAIM, RANGE], fallbackIds: ["rain.dry.streak.atLeast"], forms: forms("昨日まで、1 mm 以上の雨が無い日は {n}〜{most} 日続いています"), bind: (i) => ({ n: n(i)!, most: most(i)! }) }),
  rule({ id: "rain.dry.streak.atLeast", conditions: [...SAME, ...CLAIM, OPEN], fallbackIds: [], forms: forms("昨日まで、1 mm 以上の雨が無い日が少なくとも {n} 日続いています"), bind: (i) => ({ n: n(i)! }) }),
  // 10.2 最後に雨が降った日。何日前は暦の日数（基準日 − 終わりの日 ＋ n〜most）。終わりの日は昨日なので n＋1〜most＋1。
  rule({ id: "rain.dry.lastRain.fixed", conditions: [...SAME, ...CLAIM, EXACT], fallbackIds: ["rain.dry.lastRain.range"], forms: forms("昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {ago} 日前（{date}）です"), bind: (i, c) => ({ ago: n(i)! + 1, date: addDays(c.baseDate, -(n(i)! + 1)) }) }),
  rule({ id: "rain.dry.lastRain.range", conditions: [...SAME, ...CLAIM, RANGE], fallbackIds: ["rain.dry.unseen.atLeast"], forms: forms("昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {lo}〜{hi} 日前です"), bind: (i) => ({ lo: n(i)! + 1, hi: most(i)! + 1 }) }),
  // 期間の頭まで続くときは、最後の雨の日を言わない（WT-15）。
  rule({ id: "rain.dry.unseen.atLeast", conditions: [...SAME, ...CLAIM, OPEN], fallbackIds: [], forms: forms("昨日まで少なくとも {n} 日間、1 mm 以上の雨は確かめられていません"), bind: (i) => ({ n: n(i)! }) }),
];
export const RAIN_DRY_BY_ID: ReadonlyMap<string, WordRule<StreakInput>> = new Map(RAIN_DRY.map((r) => [r.id, r]));
