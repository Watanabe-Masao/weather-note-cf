// 冬至と日の長さの言葉（冬至と日の長さの札、12/19 外部設計レビュー ST-02・ST-08・ST-09）。画面にはまだつながない。
// 主張：shared/claims/solstice.ts の SolsticeClaim（kind ok）。言葉の層は型だけを読み、計算し直さない（差は表示の分どうし）。
// 主文は 1 つ（前・当日・後で互いに排他、sayOneOf）。補足（日の入り・昼の長さ・日の出）は主文と別に、成り立つものを並べる（ST-09）。
// 冬至を「昼がいちばん短い日」とは言わない（冬至の定義は視黄経 270 度。昼の長さは冬至のころ数秒しか変わらない）。
import type { SolsticeClaim, SunDay } from "../claims/solstice";
import { addDays } from "../dates";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type SolsticeInput = Extract<SolsticeClaim, { kind: "ok" }>;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
/** "2026-12-05" → "12/5"。 */
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
/**
 * 同じ表示の分の日が 2 日以上なら、最初の日〜最後の日（ST-03）。高知では日の入り 16:57 が 12/3〜12/7、日の出 7:11 が 1/4〜1/13 と
 * 10 日続くので、最初の日だけに「ごろ」を付けると丸める前のいちばん（1/8 ごろ）とずれて読める。表示の分の精度で言える幅をそのまま言う。
 */
const when = (dates: readonly string[]) => (dates.length > 1 ? `${md(dates[0]!)}〜${md(dates[dates.length - 1]!)}` : md(dates[0]!));
const day = (i: SolsticeInput, d: string): SunDay | undefined => i.series.find((x) => x.date === d);

/** 昼が長くなっていると言うのに要る、続けて長くなった日数（ST-02：冬至の後というだけでは言わない）。 */
export const DAYLIGHT_LONGER_RUN = 3;

const BASE: Condition<SolsticeInput> = { id: "base", says: "主張の基準日が言葉の基準日と同じ", risks: ["K07"], evaluate: (i, c) => yes(i.base === c.baseDate) };
const WITHIN: Condition<SolsticeInput> = { id: "within", says: "冬至の前後の、札を出す日数の中", risks: ["K07"], evaluate: (i) => yes(Math.abs(i.days) <= i.conds.cardDays) };
const BEFORE: Condition<SolsticeInput> = { id: "before", says: "基準日が冬至の日より前", risks: ["K07"], evaluate: (i) => yes(i.days < 0) };
const ON: Condition<SolsticeInput> = { id: "on", says: "基準日が冬至の日（札の範囲の中は、これで決まる）", risks: ["K07"], evaluate: (i) => yes(i.days === 0) };
const AFTER: Condition<SolsticeInput> = { id: "after", says: "基準日が冬至の日より後", risks: ["K07"], evaluate: (i) => yes(i.days > 0) };
const NOT_AFTER: Condition<SolsticeInput> = { id: "notAfter", says: "基準日が冬至の日か、その前（「でも」は冬至がまだのときの言い方）", risks: ["K07"], evaluate: (i) => yes(i.days <= 0) };

const SET_LATER: Condition<SolsticeInput>[] = [
  { id: "set.inside", says: "いちばん早い日の入りが探す範囲の端に無い（今季のいちばんと言える）", risks: ["K16"], evaluate: (i) => yes(!i.earliestSet.atEdge) },
  { id: "set.past", says: "いちばん早い日の入りの日（同じ表示の分の最後の日）が基準日より前", risks: ["K07"], evaluate: (i) => yes(i.earliestSet.lastDate < i.base) },
  { id: "set.diff", says: "今日の日の入りの表示の分が、いちばん早い日の入りより 1 分以上遅い（0 分の差を言わない）", risks: ["K05"], evaluate: (i) => yes(i.today.setShown - i.earliestSet.minute >= 1) },
];
const RISE_LATEST: Condition<SolsticeInput>[] = [
  { id: "rise.inside", says: "いちばん遅い日の出が探す範囲の端に無い", risks: ["K16"], evaluate: (i) => yes(!i.latestRise.atEdge) },
  { id: "rise.ahead", says: "いちばん遅い日の出の日（同じ表示の分の最初の日）が基準日より後", risks: ["K07"], evaluate: (i) => yes(i.latestRise.firstDate > i.base) },
  { id: "rise.diff", says: "いちばん遅い日の出の表示の分が、今日より 1 分以上遅い（ST-08）", risks: ["K05"], evaluate: (i) => yes(i.latestRise.minute - i.today.riseShown >= 1) },
];
/** 基準日までの DAYLIGHT_LONGER_RUN 日、どの日も前の日より昼が長い（丸める前の値で）。 */
const rising = (i: SolsticeInput): Verdict => {
  for (let k = 0; k < DAYLIGHT_LONGER_RUN; k++) {
    const a = day(i, addDays(i.base, -k - 1));
    const b = day(i, addDays(i.base, -k));
    if (!a || !b) return "unknown";
    if (!(b.daylight > a.daylight)) return "violated";
  }
  return "satisfied";
};
// 冬至の後かどうかは条件に入れない：冬至の前は昼が短くなっていくので、下の 2 つが成り立たない（入れても外して落ちる例が無い）。
const LONGER: Condition<SolsticeInput>[] = [
  { id: "daylight.overSolstice", says: "今日の昼の長さが冬至の日より長い（丸める前の値で）", risks: ["K10"], evaluate: (i) => yes(i.today.daylight > i.solsticeDay.daylight) },
  { id: "daylight.rising", says: `基準日までの ${DAYLIGHT_LONGER_RUN} 日、どの日も前の日より昼が長い（ST-02、ST-17）`, risks: ["K10", "K16"], evaluate: rising },
];

/** 主文：冬至の日の出どころ（暦要項＝convention、計算＝computed）。 */
const mainForm = (i: SolsticeInput): FormKey | null => (i.solstice.guarantee === "convention" ? "convention" : i.solstice.guarantee === "computed" ? "computed" : null);
/** 補足：時刻は計算。 */
const timeForm = (i: SolsticeInput): FormKey | null => (i.times === "computed" ? "computed" : null);
const evidence = (i: SolsticeInput) => [`solstice@${i.station}:${i.base}`, `${i.solstice.ref}`, `rev${i.conds.rev}`];
const same = (t: string) => ({ convention: t, computed: t });
const rule = (r: Omit<WordRule<SolsticeInput>, "version" | "evidence" | "tests" | "fallbackIds">): WordRule<SolsticeInput> => ({
  version: 1,
  evidence,
  tests: ["test/words/solstice.test.ts"],
  fallbackIds: [],
  ...r,
});

export const SOLSTICE_WORDS: readonly WordRule<SolsticeInput>[] = [
  rule({ id: "sun.solstice.before", mainIndicator: "solstice.days", conditions: [BASE, WITHIN, BEFORE], forms: same("あと {n} 日で冬至"), formOf: mainForm, bind: (i) => ({ n: -i.days }) }),
  rule({ id: "sun.solstice.day", mainIndicator: "solstice.days", conditions: [BASE, ON], forms: same("今日は冬至"), formOf: mainForm, bind: () => ({}) }),
  rule({ id: "sun.solstice.after", mainIndicator: "solstice.days", conditions: [BASE, WITHIN, AFTER], forms: same("冬至から {n} 日"), formOf: mainForm, bind: (i) => ({ n: i.days }) }),
  rule({
    id: "sun.set.later",
    mainIndicator: "sun.set",
    conditions: [BASE, WITHIN, NOT_AFTER, ...SET_LATER],
    forms: { computed: "でも日の入りは、いちばん早かった {when} より {k} 分遅くなっています" },
    formOf: timeForm,
    bind: (i) => ({ when: when(i.earliestSet.dates), k: i.today.setShown - i.earliestSet.minute }),
  }),
  rule({ id: "sun.daylight.longer", mainIndicator: "sun.daylight", conditions: [BASE, WITHIN, ...LONGER], forms: { computed: "昼は少しずつ長くなっています" }, formOf: timeForm, bind: () => ({}) }),
  rule({
    id: "sun.rise.latest",
    mainIndicator: "sun.rise",
    conditions: [BASE, WITHIN, AFTER, ...RISE_LATEST],
    forms: { computed: "日の出がいちばん遅くなるのは {when} です" },
    formOf: timeForm,
    bind: (i) => ({ when: when(i.latestRise.dates) }),
  }),
];
export const SOLSTICE_WORDS_BY_ID: ReadonlyMap<string, WordRule<SolsticeInput>> = new Map(SOLSTICE_WORDS.map((r) => [r.id, r]));
/** 主文（互いに排他）。 */
export const SOLSTICE_MAIN = ["sun.solstice.before", "sun.solstice.day", "sun.solstice.after"] as const;
/** 補足（成り立つものを、この順に並べる）。 */
export const SOLSTICE_NOTES = ["sun.set.later", "sun.daylight.longer", "sun.rise.latest"] as const;
