// 去年のこの時期と比べる言葉（12/19 統合審査 R-01・R-03）：主張 shared/claims/lastYearMax.ts の答えから一言を 1 つだけ選ぶ。
// 見出しは「最高気温」（最低と取り違えない）。一言は「去年のこの時期のどの日よりも低い／高い」の形（「なかった低さ」などは使わない）。
// 確かさの順（R-01、どの組み合わせでも主文は 0 か 1）：
//   確定の観測        → 確定の文（低い・高い）。
//   予報（＋ここまで）：高い側は、ここまでの観測がすでに去年のいちばん高い値を超えていれば「すでに」、まだなら予報の文。
//                       低い側は、ここまでの観測が去年のいちばん低い値以上なら言わない（日の最高はもう下回れない）。まだ下なら予報の文。
//   ここまでの観測が予報に届いた（lower・soFar の印）：高い側は「すでに」。低い側は、予報も観測以下なので予報の文。
//   締めの前の速報など、予報の無い lower：高い側だけ「すでに」。低い側は言わない（このあと上がりうる）。
// 等しい値（去年の端と同じ）は言わない（主張の low・high）。
import { formatNumber } from "../numbers";
import type { LastYearMaxClaim } from "../claims/lastYearMax";
import type { Said } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type LastYearMaxInput = Extract<LastYearMaxClaim, { kind: "ok" }>;
export type LastYearPick = { side: "below" | "above"; form: "observed" | "forecast" | "soFar" } | null;

/** 確かさの順で、言う向きと形を 1 つ選ぶ（R-01 の表）。言わないなら null。 */
export function lastYearPick(i: LastYearMaxInput): LastYearPick {
  if (i.guarantee === "observed" && i.valueKind === "fixed") return i.side === "below" || i.side === "above" ? { side: i.side, form: "observed" } : null;
  if (i.guarantee === "observed") {
    // lower：日の最高は v 以上。
    if (i.side === "above") return { side: "above", form: "soFar" };
    if (i.side === "below" && i.soFarMark) return { side: "below", form: "forecast" }; // 予報は観測以下（overlayObserved が観測に替えた）
    return null;
  }
  // 予報の値（ここまでの観測 soFar は予報より低い）。
  if (i.soFarSide === "above") return { side: "above", form: "soFar" };
  if (i.side === "above") return { side: "above", form: "forecast" };
  if (i.side === "below") return i.soFar != null && i.soFar >= i.low.v ? null : { side: "below", form: "forecast" };
  return null;
}

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<LastYearMaxInput>;
const c = (id: string, says: string, risks: string[], f: (i: LastYearMaxInput, base: string) => boolean): Cond => ({ id, says, risks, evaluate: (i, ctx) => yes(f(i, ctx.baseDate)) });
const pickIs = (side: "below" | "above", forms: readonly string[]) => (i: LastYearMaxInput) => {
  const p = lastYearPick(i);
  return p != null && p.side === side && forms.includes(p.form);
};

const SAME = c("today", "主張の今日が基準日（今日の最高気温の主張）", ["K07"], (i, b) => i.today === b);
const WHOLE = c("window.whole", "去年の窓の 31 日が全部確定の観測（主張が断っていない）", ["K01"], (i) => i.series.length === 31);
const BELOW = c("pick.below", "確かさの順で選ぶと低い側（確定の観測、または予報で、ここまでの観測が去年のいちばん低い値より低い）", ["K05", "K06"], pickIs("below", ["observed", "forecast"]));
const ABOVE = c("pick.above", "確かさの順で選ぶと高い側（確定の観測、または予報で、ここまでの観測はまだ去年のいちばん高い値以下）", ["K05", "K06"], pickIs("above", ["observed", "forecast"]));
const ALREADY = c("pick.already", "ここまでの観測がすでに去年のいちばん高い値より高い", ["K05", "K06"], pickIs("above", ["soFar"]));

const c1 = (v: number) => formatNumber(v, 1) + "℃";
const md = (d: string) => [String(+d.slice(5, 7)), String(+d.slice(8, 10))].join("/");
const formOf = (i: LastYearMaxInput): FormKey | null => lastYearPick(i)?.form ?? null;
const evidence = (i: LastYearMaxInput) => [`day.max@${i.station}:${i.today}`, `period.lowestMax@${i.station}:${i.window.from}~${i.window.to}`, `period.highestMax@${i.station}:${i.window.from}~${i.window.to}`];
const OF = "去年のこの時期のどの日よりも";
const SUBJECT = "今日の最高気温は、";

/** 根拠の 1 行（R-02：去年の期間と端の日を出す）。 */
export function lastYearScope(i: LastYearMaxInput, side: "below" | "above"): string {
  const p = lastYearPick(i);
  const shown = p?.form === "soFar" && i.soFar != null && i.guarantee === "forecast" ? i.soFar : i.v;
  const how = p?.form === "soFar" ? "（ここまで）" : i.guarantee === "forecast" ? "（予報）" : "";
  const end = side === "below" ? i.low : i.high;
  const more = end.dates.length > 1 ? [" ほか ", String(end.dates.length - 1), " 日"].join("") : "";
  return ["今日 ", c1(shown), how, "・去年 ", md(i.window.from), "〜", md(i.window.to), " でいちばん", side === "below" ? "低い" : "高い", " ", c1(end.v), "（", md(end.dates[0]!), more, "）"].join("");
}

const rule = (id: string, conditions: Cond[], forms: Partial<Record<FormKey, string>>, side: "below" | "above"): WordRule<LastYearMaxInput> => ({
  version: 1,
  mainIndicator: "day.max",
  id,
  conditions,
  forms,
  formOf,
  evidence,
  tests: ["test/words/last-year-max.test.ts"],
  fallbackIds: [],
  bind: () => ({}),
  parts: (i) => {
    const f = formOf(i);
    const word = side === "below" ? (f === "forecast" ? "低く" : "低い") : f === "forecast" ? "高く" : "高い";
    const head = f === "soFar" ? ["すでに", OF].join("") : OF;
    const tail = f === "forecast" ? "なる予報" : "";
    return { lead: [head, word, tail].join(""), head, word, tail, side, scope: lastYearScope(i, side), from: md(i.window.from), to: md(i.window.to) };
  },
});

export const LAST_YEAR_WORDS: readonly WordRule<LastYearMaxInput>[] = [
  rule("lastYear.max.below", [SAME, WHOLE, BELOW], { observed: `${SUBJECT}${OF}低い`, forecast: `${SUBJECT}${OF}低くなる予報` }, "below"),
  rule("lastYear.max.above", [SAME, WHOLE, ABOVE], { observed: `${SUBJECT}${OF}高い`, forecast: `${SUBJECT}${OF}高くなる予報` }, "above"),
  rule("lastYear.max.above.already", [SAME, WHOLE, ALREADY], { soFar: `${SUBJECT}すでに${OF}高い` }, "above"),
];
export const LAST_YEAR_BY_ID: ReadonlyMap<string, WordRule<LastYearMaxInput>> = new Map(LAST_YEAR_WORDS.map((r) => [r.id, r]));
export const LAST_YEAR_MAIN: readonly string[] = LAST_YEAR_WORDS.map((r) => r.id);

/** Worker の札の文：今日の最高気温と、去年のこの時期。 */
export const lastYearMaxSaid = (s: Stated<OnDay<LastYearMaxInput>>): Said | null => sayState(LAST_YEAR_MAIN, LAST_YEAR_BY_ID, s);
