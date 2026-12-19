// 言葉：最高気温の流れ（昨日 → 今日 → 明日。12/19 渡辺さん「伝えたいことが主役」「流れの言葉を足す」、案 widget-types/前後の日と比べて_伝えたいことと形_案）。
// 伝えたいこと：今日は昨日より上がる（下がる）、明日はまた下がる（さらに上がる）という流れ。
// 主張：X1 の比べ 3 つ（どれも X1 の正本 question・combine が作る）。値はその中の片側を読むだけで、比べ直さない。
// - 昨日：昨日と一昨日の比べ（pastPair）の後の側＝昨日の日の最高（観測、幅なし）。
// - 今日・明日：明日と今日の比べ（tomorrowVsToday）の両側＝同じ発表の予報の日の最高（X1 が同じ予報の量で幅なしを確かめる）。
// - 今日ここまで：今日と昨日の比べ（todayVsYesterday）の後の側＝今日 1〜T 時の観測。今日の予報の最高がこれより低ければ予報は外れているので言わない。
// 量はどれも日の最高にそろう（今日 T 時までの値と昨日の日の最高を並べない）。知り方は昨日だけ観測で、文の終わりに「予報」と言う（言い方 outlook）。
// 見せる差は X1 の shownDiff（両側を見せる桁に丸めてから引く）。昨日（観測 0.1℃）と今日（予報 1℃）の差は 1℃ 単位になり、図の 2 つの数
// （10.8 と 16.0）から引いた差と合わないので、昨日と今日は向きだけ言う（数は図の点にある）。明日と今日は同じ桁の予報どうしなので数も言う。
// 今日と明日が同じ予報の量で幅なしなのは X1 の combine が確かめるので、条件を重ねない（重ねると外しても落ちない条件になる）。
// 「同じ」の日は流れの言葉を持たない（明日と今日の言葉 maxNear が言う）。
import { addDays } from "../dates";
import { formatNumber } from "../numbers";
import { type Compared, shownDiff } from "../x1/question";
import type { X1Value } from "../x1/types";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export interface MaxFlowInput {
  /** 昨日と一昨日（見ている日＝昨日の 1 日前）。 */
  past: Compared;
  /** 今日と昨日（今日 1〜T 時）。 */
  soFar: Compared;
  /** 明日と今日（予報）。 */
  ahead: Compared;
}

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Val = { y: X1Value; t: X1Value; m: X1Value; s: X1Value };
const vals = (i: MaxFlowInput): Val | null =>
  i.past.state === "ok" && i.ahead.state === "ok" && i.soFar.state === "ok" ? { y: i.past.later, t: i.ahead.earlier, m: i.ahead.later, s: i.soFar.later } : null;
const sd = (later: X1Value, earlier: X1Value) => shownDiff(later, earlier).d;
const on = (f: (v: Val) => boolean) => (i: MaxFlowInput): Verdict => {
  const v = vals(i);
  return v == null ? "unknown" : yes(f(v));
};

const COMMON: Condition<MaxFlowInput>[] = [
  {
    id: "days.base",
    says: "3 つの比べの日が基準日のとおり（昨日と一昨日・今日と昨日・明日と今日）",
    risks: ["K06", "K07"],
    evaluate: (i, c) => {
      const b = c.baseDate;
      return yes(
        i.past.q.later === addDays(b, -1) && i.past.q.earlier === addDays(b, -2) && i.soFar.q.later === b && i.soFar.q.earlier === addDays(b, -1) && i.ahead.q.later === addDays(b, 1) && i.ahead.q.earlier === b,
      );
    },
  },
  { id: "yesterday.day", says: "昨日の値が日の最高の観測で幅なし（下限の日の最高から流れを言わない）", risks: ["K04", "K15"], evaluate: on((v) => v.y.meaning.quantity === "day" && v.y.knowing.how === "observed" && v.y.knowing.kind === "fixed") },
  { id: "soFar.notAbove", says: "今日ここまでの観測の最高が、今日の予報の最高を超えていない（超えていれば予報は外れている）", risks: ["K04", "K11"], evaluate: on((v) => v.s.knowing.how === "observed" && sd(v.t, v.s) >= 0) },
];
const dirs = (a: ">" | "<", b: ">" | "<"): Condition<MaxFlowInput>[] => [
  { id: `today${a}yesterday`, says: `今日の予報の最高が昨日の観測の最高${a === ">" ? "より高い" : "より低い"}（見せる差）`, risks: ["K10"], evaluate: on((v) => (a === ">" ? sd(v.t, v.y) > 0 : sd(v.t, v.y) < 0)) },
  { id: `tomorrow${b}today`, says: `明日の予報の最高が今日の予報の最高${b === ">" ? "より高い" : "より低い"}（見せる差）`, risks: ["K10"], evaluate: on((v) => (b === ">" ? sd(v.m, v.t) > 0 : sd(v.m, v.t) < 0)) },
];
// 言い方：昨日が確定前（速報）なら「（昨日は速報値）」。今日・明日の予報が確定前の印を持てば言い方が無い（断る）。
const formOf = (i: MaxFlowInput): FormKey | null => {
  const v = vals(i);
  if (!v) return null;
  if (v.t.knowing.provisional || v.m.knowing.provisional) return null;
  return v.y.knowing.provisional ? "outlookProvisional" : "outlook";
};
const bind = (i: MaxFlowInput): Record<string, string | number> => {
  const v = vals(i);
  if (!v) return {};
  return { y: formatNumber(Math.abs(sd(v.m, v.t)), 1) };
};
const rule = (id: string, a: ">" | "<", b: ">" | "<", text: string): WordRule<MaxFlowInput> => ({
  id,
  version: 1,
  mainIndicator: "x1.max",
  conditions: [...COMMON, ...dirs(a, b)],
  forms: { outlook: text, outlookProvisional: `${text}（昨日は速報値）` },
  formOf,
  bind,
  evidence: (i) => [i.past, i.soFar, i.ahead].map((c) => `x1:${c.q.station}:${c.q.later}-${c.q.earlier}`),
  fallbackIds: [],
  tests: ["test/words/maxFlow.test.ts"],
});

export const MAX_FLOW: readonly WordRule<MaxFlowInput>[] = [
  rule("temp.max.flow.upDown", ">", "<", "今日は昨日より高く、明日は {y}℃ 下がる予報"),
  rule("temp.max.flow.downUp", "<", ">", "今日は昨日より低く、明日は {y}℃ 上がる予報"),
  rule("temp.max.flow.upUp", ">", ">", "今日は昨日より高く、明日はさらに {y}℃ 上がる予報"),
  rule("temp.max.flow.downDown", "<", "<", "今日は昨日より低く、明日はさらに {y}℃ 下がる予報"),
];
export const MAX_FLOW_BY_ID: ReadonlyMap<string, WordRule<MaxFlowInput>> = new Map(MAX_FLOW.map((r) => [r.id, r]));
export const MAX_FLOW_IDS = MAX_FLOW.map((r) => r.id);
