// 去年のこの時期と比べる言葉（12/19 統合審査 R-01・R-03）：主張 shared/claims/lastYearMax.ts の答えから一言を 1 つだけ選ぶ。
// 見出しは「最高気温」（最低と取り違えない）。一言は「去年のこの時期のどの日よりも低い／高い」の形（「なかった低さ」などは使わない）。
// どちらの側をどの確かさで言うか（R-01 の順）は、状態の側（主張の now.pick）が決める。ここはその名前から文を選ぶだけ。
// 等しい値（去年の端と同じ）は言わない（主張の low・high）。
import { formatNumber } from "../numbers";
import type { LastYearMaxClaim, LastYearPick } from "../claims/lastYearMax";
import { type Said, say, sayNumber } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type LastYearMaxInput = Extract<LastYearMaxClaim, { kind: "ok" }>;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<LastYearMaxInput>;
const c = (id: string, says: string, risks: string[], f: (i: LastYearMaxInput, base: string) => boolean): Cond => ({ id, says, risks, evaluate: (i, ctx) => yes(f(i, ctx.baseDate)) });
const pickIs = (side: LastYearPick["side"], forms: readonly LastYearPick["form"][]) => (i: LastYearMaxInput) => i.now.pick !== null && i.now.pick.side === side && forms.includes(i.now.pick.form);

const SAME = c("today", "主張の今日が基準日（今日の最高気温の主張）", ["K07"], (i, b) => i.today === b);
const WHOLE = c("window.whole", "去年の窓の 31 日が全部確定の観測（主張が断っていない）", ["K01"], (i) => i.now.whole);
const BELOW = c("pick.below", "確かさの順で選ぶと低い側（確定の観測、または予報で、ここまでの観測が去年のいちばん低い値より低い）", ["K05", "K06"], pickIs("below", ["observed", "forecast"]));
const ABOVE = c("pick.above", "確かさの順で選ぶと高い側（確定の観測、または予報で、ここまでの観測はまだ去年のいちばん高い値以下）", ["K05", "K06"], pickIs("above", ["observed", "forecast"]));
const ALREADY = c("pick.already", "ここまでの観測がすでに去年のいちばん高い値より高い", ["K05", "K06"], pickIs("above", ["soFar"]));

const c1 = (v: number) => formatNumber(v, 1) + "℃";
const md = (d: string) => [String(+d.slice(5, 7)), String(+d.slice(8, 10))].join("/");
const formOf = (i: LastYearMaxInput): FormKey | null => i.now.pick?.form ?? null;
const evidence = (i: LastYearMaxInput) => [`day.max@${i.station}:${i.today}`, `period.lowestMax@${i.station}:${i.window.from}~${i.window.to}`, `period.highestMax@${i.station}:${i.window.from}~${i.window.to}`];
const OF = "去年のこの時期のどの日よりも";
const SUBJECT = "今日の最高気温は、";

const HOW: Readonly<Record<LastYearMaxInput["now"]["shown"]["how"], string>> = { soFar: "（ここまで）", forecast: "（予報）", day: "" };
/** 根拠の 1 行（R-02：去年の期間と端の日を出す）。 */
const scopeOf = ({ window, now: { shown, end } }: LastYearMaxInput, side: LastYearPick["side"]): string => {
  const more = end.others === null ? "" : [" ほか ", String(end.others), " 日"].join("");
  return ["今日 ", c1(shown.v), HOW[shown.how], "・去年 ", md(window.from), "〜", md(window.to), " でいちばん", side === "below" ? "低い" : "高い", " ", c1(end.v), "（", md(end.date), more, "）"].join("");
};

const rule = (id: string, conditions: Cond[], forms: Partial<Record<FormKey, string>>, side: LastYearPick["side"]): WordRule<LastYearMaxInput> => ({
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
    return { lead: [head, word, tail].join(""), head, word, tail, side, scope: scopeOf(i, side), from: md(i.window.from), to: md(i.window.to), source: f === "forecast" ? "予報" : "観測" };
  },
});

export const LAST_YEAR_WORDS: readonly WordRule<LastYearMaxInput>[] = [
  rule("lastYear.max.below", [SAME, WHOLE, BELOW], { observed: `${SUBJECT}${OF}低い`, forecast: `${SUBJECT}${OF}低くなる予報` }, "below"),
  rule("lastYear.max.above", [SAME, WHOLE, ABOVE], { observed: `${SUBJECT}${OF}高い`, forecast: `${SUBJECT}${OF}高くなる予報` }, "above"),
  rule("lastYear.max.above.already", [SAME, WHOLE, ALREADY], { soFar: `${SUBJECT}すでに${OF}高い` }, "above"),
];
export const LAST_YEAR_BY_ID: ReadonlyMap<string, WordRule<LastYearMaxInput>> = new Map(LAST_YEAR_WORDS.map((r) => [r.id, r]));
export const LAST_YEAR_MAIN: readonly string[] = LAST_YEAR_WORDS.map((r) => r.id);

/** ⓘ の中：窓と、上回る日の多さが去年の暖かさで変わること（R-07）。 */
export const LAST_YEAR_NOTE =
  "去年の同じ日の前後 15 日（31 日）の毎日の最高気温（確定した観測）と比べています。31 日のうち 1 日でも記録が欠けていれば出しません。同じ値は「よりも」に入れません。上回る日・下回る日の多さは、去年のこの時期が暖かかったか寒かったかで変わります。";
/** 図の括弧の横の字：差（太字にする）と、向き。差が無ければ null。 */
export const lastYearGapSaid = ({ now: { gap, pick } }: LastYearMaxInput): { by: Said; way: Said } | null =>
  gap === null || pick === null ? null : { by: sayNumber(gap, 1, "℃"), way: pick.side === "below" ? say` 低い` : say` 高い` };

/** Worker の札の文：今日の最高気温と、去年のこの時期。 */
export const lastYearMaxSaid = (s: Stated<OnDay<LastYearMaxInput>>): Said | null => sayState(LAST_YEAR_MAIN, LAST_YEAR_BY_ID, s);
