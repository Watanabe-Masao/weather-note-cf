// 最初に登録する言葉：1 mm 以上の雨が無い日の続き（言葉の成立条件の共通仕様 第 3 版 10.1・10.2）。画面にはつながない。
// 主張：streak.dryDays（agg.streak@1）の Finding と、呼んだ引数（地点・期間）。Finding は地点と期間を持たないので、組で受ける（W2-02）。
// 今日の雨の主張は無いので、今を言わず「昨日まで」と範囲を言う（W2-01）。「雨が無い」「雨なし」とは言わない（1 mm 未満の日も数える、WT-13）。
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
const RANGE: Condition<StreakInput> = { id: "range", says: "始まりの前の日は確かだが、間に分からない日がある（n〜most の範囲）", risks: ["K04", "K05"], evaluate: (i) => (unknownDays(i) == null ? "unknown" : yes(hasEdge(i) && unknownDays(i)! >= 1 && most(i) != null)) };
const OPEN: Condition<StreakInput> = { id: "open", says: "期間の頭まで続いている（始まりの前の日を確かめていない）", risks: ["K04", "K16"], evaluate: (i) => yes(!hasEdge(i)) };

// 予報の行は agg.streak が断るので、Finding は観測だけ。系列の出どころが観測でなければ言い方を持たない（断る）。
const formOf = (i: StreakInput): FormKey | null => (i.finding.var.origin === "obs" ? "observed" : null);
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
  rule({ id: "rain.dry.streak.fixed", conditions: [...SAME, EXACT], fallbackIds: ["rain.dry.streak.range"], forms: { observed: "昨日まで、1 mm 以上の雨が無い日が {n} 日続いています" }, bind: (i) => ({ n: n(i)! }) }),
  rule({ id: "rain.dry.streak.range", conditions: [...SAME, RANGE], fallbackIds: ["rain.dry.streak.atLeast"], forms: { observed: "昨日まで、1 mm 以上の雨が無い日は {n}〜{most} 日続いています" }, bind: (i) => ({ n: n(i)!, most: most(i)! }) }),
  rule({ id: "rain.dry.streak.atLeast", conditions: [...SAME, OPEN], fallbackIds: [], forms: { observed: "昨日まで、1 mm 以上の雨が無い日が少なくとも {n} 日続いています" }, bind: (i) => ({ n: n(i)! }) }),
  // 10.2 最後に雨が降った日。何日前は暦の日数（基準日 − 終わりの日 ＋ n〜most）。終わりの日は昨日なので n＋1〜most＋1。
  rule({ id: "rain.dry.lastRain.fixed", conditions: [...SAME, EXACT], fallbackIds: ["rain.dry.lastRain.range"], forms: { observed: "昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {ago} 日前（{date}）です" }, bind: (i, c) => ({ ago: n(i)! + 1, date: addDays(c.baseDate, -(n(i)! + 1)) }) }),
  rule({ id: "rain.dry.lastRain.range", conditions: [...SAME, RANGE], fallbackIds: ["rain.dry.unseen.atLeast"], forms: { observed: "昨日までの記録で、最後に 1 mm 以上の雨が降ったのは {lo}〜{hi} 日前です" }, bind: (i) => ({ lo: n(i)! + 1, hi: most(i)! + 1 }) }),
  // 期間の頭まで続くときは、最後の雨の日を言わない（WT-15）。
  rule({ id: "rain.dry.unseen.atLeast", conditions: [...SAME, OPEN], fallbackIds: [], forms: { observed: "昨日まで少なくとも {n} 日間、1 mm 以上の雨は確かめられていません" }, bind: (i) => ({ n: n(i)! }) }),
];
export const RAIN_DRY_BY_ID: ReadonlyMap<string, WordRule<StreakInput>> = new Map(RAIN_DRY.map((r) => [r.id, r]));
