// 朝と夕方の折り返しの言葉（第 2 版の設計と統合審査 R-01〜R-04・R-10）。画面にはまだつながない。
// 主張：shared/claims/solstice.ts の SolsticeClaim（kind ok）。言葉の層は型だけを読み、計算し直さない。
// 主文 6 つは、基準日と主張の区切りの日（marks・冬至）を比べる条件だけで分かれ、作りで排他になる（R-01：sayOneOf の順に頼らない）。
// 添える行（note）と読み上げの文（speech）は主文に従う（同じ言葉の bind で作る）。読み上げは主文の起点の分けを、主張の数のまま入れる。
// 言わないこと：冬至を「昼がいちばん短い日」と言わない／1 日あたりの秒の差に数を付けない／折り返しの日は「ごろ」を付ける／
// 表示の時刻が止まっている間に「まだ遅くなります」と言わない（R-03）。
import type { SolsticeClaim, Split } from "../claims/solstice";
import type { Said } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type SolsticeInput = Extract<SolsticeClaim, { kind: "ok" }>;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
/** "2026-12-05" → "12/5"。 */
const md = (d: string) => [String(+d.slice(5, 7)), String(+d.slice(8, 10))].join("/");
/** 分を "7:11"。 */
const hm = (min: number) => [String((min - (min % 60)) / 60), String(min % 60).padStart(2, "0")].join(":");

type Cond = Condition<SolsticeInput>;
const c = (id: string, says: string, risks: string[], f: (i: SolsticeInput) => boolean): Cond => ({ id, says, risks, evaluate: (i) => yes(f(i)) });
const BASE: Cond = { id: "base", says: "主張の基準日が言葉の基準日と同じ", risks: ["K07"], evaluate: (i, ctx) => yes(i.base === ctx.baseDate) };
const IN = c("window", "基準日が期間の中（始まり〜終わり、どちらも含む）", ["K07"], (i) => i.base >= i.marks.from && i.base <= i.marks.to);
const BEFORE = c("before", "基準日が冬至の日より前", ["K07"], (i) => i.base < i.solstice.date);
const ON = c("on", "基準日が冬至の日", ["K07"], (i) => i.base === i.solstice.date);
const AFTER = c("after", "基準日が冬至の日より後", ["K07"], (i) => i.base > i.solstice.date);
const PRE_SWITCH = c("preSwitch", "基準日が切り替えの日より前（切り替えの日が無ければ前とみる）", ["K16"], (i) => i.marks.switchDay == null || i.base < i.marks.switchDay);
const SWITCHED = c("switched", "基準日が切り替えの日か、その後（表示の昼が冬至の日より 1 分以上長いまま）", ["K16"], (i) => i.marks.switchDay != null && i.base >= i.marks.switchDay);
const PRE_FLAT = c("preFlat", "基準日が、表示の日の出がいちばん遅い分になる最初の日より前（表示の日の出はまだ遅くなる、R-03）", ["K16"], (i) => i.base < i.marks.riseFlatFrom);
const FLAT = c("flat", "基準日が、表示の日の出がいちばん遅い分の日の中（最初〜最後）", ["K16"], (i) => i.base >= i.marks.riseFlatFrom && i.base <= i.marks.riseFlatTo);
const DOWN = c("down", "基準日が、表示の日の出が 1 分以上早くなった最初の日か、その後", ["K16"], (i) => i.base >= i.marks.riseDown);
const SHORTER = c("shorter", "今日の昼が前の日より短い（丸める前。向きだけを言う、判断 4）", ["K10"], (i) => i.today.daylight < i.yesterday.daylight);

/** 冬至の日を言う文は冬至の出どころ（暦要項＝convention、計算＝computed）。時刻だけを言う文は computed。 */
const solForm = (i: SolsticeInput): FormKey | null => (i.solstice.guarantee === "convention" ? "convention" : i.solstice.guarantee === "computed" ? "computed" : null);
const timeForm = (i: SolsticeInput): FormKey | null => (i.times === "computed" ? "computed" : null);
const both = (t: string) => ({ convention: t, computed: t });

/**
 * 分けの言い方（12/21 読み物の 2 回目のレビュー Q02：札と記事で呼び方と向きをそろえる）。値は明るい時間の増減（朝は日の出が早いほど＋）。
 * 札でも読み物でも、時刻の向きで言う：日の出「11 分遅く」、日の入り「4 分遅く」、昼の長さ「7 分短く」。
 */
export const SPLIT_WORDS = {
  morning: { name: "日の出", word: (v: number) => (v === 0 ? "変わらず" : v < 0 ? "分遅く" : "分早く") },
  evening: { name: "日の入り", word: (v: number) => (v === 0 ? "変わらず" : v > 0 ? "分遅く" : "分早く") },
  day: { name: "昼の長さ", word: (v: number) => (v === 0 ? "変わらず" : v > 0 ? "分長く" : "分短く") },
} as const;
/** 分けの読み上げの 1 つ：「11 分遅く」「変わらず」。 */
const part = (k: keyof typeof SPLIT_WORDS, v: number) => (v === 0 ? "変わらず" : [" ", String(Math.abs(v)), " ", SPLIT_WORDS[k].word(v)].join(""));
/** 起点の言い方：折り返しは丸める前のいちばんの日なので「ごろ」、冬至は暦の日なので付けない。 */
export type Origin = "setTurn" | "solstice" | "riseTurn";
const fromText = (o: Origin, s: Split) => (o === "solstice" ? ["冬至の ", md(s.from), " から"].join("") : [md(s.from), " ごろから"].join(""));
/** 読み上げの文（図の代わり）。数は主張の分けのまま。 */
export const splitSpeech = (o: Origin, s: Split): string =>
  s.morning === 0 && s.evening === 0
    ? [fromText(o, s), "今日まで、日の出と日の入りの時刻は変わっていません"].join("")
    : [fromText(o, s), "今日まで、日の出は", part("morning", s.morning), "、日の入りは", part("evening", s.evening), "、昼の長さは", part("day", s.day), "なりました"].join("");
/** 起点ごとの分け。 */
export const splitOfOrigin = (i: SolsticeInput, o: Origin): Split => (o === "setTurn" ? i.split.fromSetTurn : o === "solstice" ? i.split.fromSolstice : i.split.fromRiseTurn);

const evidence = (i: SolsticeInput) => [`solstice@${i.station}:${i.base}`, i.solstice.ref, i.timesRef, `rev${i.conds.rev}`];
export type SolsticeRule = WordRule<SolsticeInput> & { origin: Origin };
type Part = Pick<WordRule<SolsticeInput>, "id" | "conditions" | "forms" | "formOf"> & {
  origin: Origin;
  note: (i: SolsticeInput) => string;
};
const rule = (r: Part): SolsticeRule => ({
  version: 1,
  mainIndicator: "sun.turn",
  evidence,
  tests: ["test/words/solstice.test.ts"],
  fallbackIds: [],
  id: r.id,
  conditions: r.conditions,
  forms: r.forms,
  formOf: r.formOf,
  origin: r.origin,
  bind: () => ({}),
  parts: (i) => ({ note: r.note(i), lead: [fromText(r.origin, splitOfOrigin(i, r.origin)), "今日まで"].join(""), speech: splitSpeech(r.origin, splitOfOrigin(i, r.origin)) }),
});

export const SOLSTICE_WORDS: readonly SolsticeRule[] = [
  rule({
    id: "sun.turn.before",
    conditions: [BASE, IN, BEFORE, PRE_FLAT, SHORTER],
    forms: both("昼はまだ短くなっていますが、日の入りはもう遅くなっています"),
    formOf: solForm,
    note: (i) => ["冬至まであと", String(-i.days), "日"].join(" "),
    origin: "setTurn",
  }),
  rule({
    id: "sun.turn.day",
    conditions: [BASE, IN, ON, PRE_FLAT],
    forms: both("今日は冬至。夕方はもう延びていて、朝はまだ遅くなります"),
    formOf: solForm,
    note: () => "朝と夕方で、折り返す日が違います",
    origin: "setTurn",
  }),
  rule({
    id: "sun.turn.after.early",
    conditions: [BASE, IN, AFTER, PRE_SWITCH, PRE_FLAT],
    forms: both("冬至を過ぎました。夕方はもう延びていて、朝はまだ遅くなります"),
    formOf: solForm,
    note: (i) => ["冬至から", String(i.days), "日"].join(" "),
    origin: "setTurn",
  }),
  rule({
    id: "sun.turn.after.longer",
    conditions: [BASE, IN, AFTER, SWITCHED, PRE_FLAT],
    forms: { computed: "昼は長くなってきましたが、朝はまだ遅くなります" },
    formOf: timeForm,
    note: (i) => ["冬至から", String(i.days), "日"].join(" "),
    origin: "solstice",
  }),
  rule({
    id: "sun.turn.riseFlat",
    conditions: [BASE, IN, AFTER, FLAT],
    forms: { computed: "日の出はいちばん遅いころです。このあと朝も早くなっていきます" },
    formOf: timeForm,
    note: (i) => ["日の出は", hm(i.riseTurn.shown.minute), "のままです"].join(" "),
    origin: "solstice",
  }),
  rule({
    id: "sun.turn.bothLonger",
    conditions: [BASE, IN, AFTER, DOWN],
    forms: { computed: "朝も夕方も、明るい時間が延びています" },
    formOf: timeForm,
    note: () => "日の出も、いちばん遅かったころより早くなりました",
    origin: "riseTurn",
  }),
];
export const SOLSTICE_WORDS_BY_ID: ReadonlyMap<string, SolsticeRule> = new Map(SOLSTICE_WORDS.map((r) => [r.id, r]));
/** 主文（作りで互いに排他）。 */
export const SOLSTICE_MAIN: readonly string[] = SOLSTICE_WORDS.map((r) => r.id);

/** Worker の札の文：朝と夕方の折り返し。 */
export const solsticeSaid = (s: Stated<OnDay<SolsticeInput>>): Said | null => sayState(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, s);
