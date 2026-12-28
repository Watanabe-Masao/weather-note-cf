// 言葉：季節の始まり（12/28 渡辺さん「3つとも作る」、見本「昨日は、今季はじめての冬日」）。
// 主張：季節の始まりの札の側（shared/claims/seasonFirstCard.ts）が決めた線・種類・日数だけを読む。ここは数えない・比べない。
// 主文は、前置き（lead）と言いたいこと（point）の 2 つに分けて渡し、画面が続けて 1 行に描く（言いたいことだけを項目の色にするため）。つなぐと 1 つの文になる。
// 決めたこと：
//   - 寒い側は「今季」（8/1 から）、暖かい側は「今年」（1/1 から）。どこから数えたかは根拠の行に書く。
//   - 「冬が来た」「夏が来た」のような季節の判定も、早い・遅いも言わない（図で見せる）。
//   - 線の名前（冬日・夏日など）には、根拠の行で決まりの温度を添える。最低 25℃ 以上は「熱帯夜」と呼ばない（seasonFirst.ts の決まり）。
//   - 昨日の値が速報の間は、根拠の行に「昨日の値は速報値」と出す。
import type { FirstLineId } from "../claims/seasonFirst";
import type { SeasonFirstSay } from "../claims/seasonFirstCard";
import type { Said, Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type Rule = WordRule<SeasonFirstSay>;
type What = SeasonFirstSay["what"];
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
/** 線の名前と、根拠の行に添える決まり（名前がもう温度を言っている線には無い）。 */
const LINES: Readonly<Record<FirstLineId, { name: string; def: string; since: string; season: string }>> = {
  winterDay: { name: "冬日", def: "最低0℃未満", since: "8月1日", season: "今季" },
  min5: { name: "最低5℃未満の日", def: "", since: "8月1日", season: "今季" },
  max10: { name: "最高10℃未満の日", def: "", since: "8月1日", season: "今季" },
  summerDay: { name: "夏日", def: "最高25℃以上", since: "1月1日", season: "今年" },
  midsummerDay: { name: "真夏日", def: "最高30℃以上", since: "1月1日", season: "今年" },
  hotDay: { name: "猛暑日", def: "最高35℃以上", since: "1月1日", season: "今年" },
  min25: { name: "最低25℃以上の日", def: "", since: "1月1日", season: "今年" },
};
const nameOf = (l: (typeof LINES)[FirstLineId]) => (l.def ? `${l.name}（${l.def}）` : l.name);
const IDS = Object.keys(LINES) as FirstLineId[];
const WHATS: readonly What[] = ["first", "run", "ago"];

const isLine = (id: FirstLineId): Condition<SeasonFirstSay> => ({ id: `line.${id}`, says: `昨日が ${LINES[id].name} に当たる`, risks: ["K04"], evaluate: (i) => yes(i.line === id) });
const IS: Readonly<Record<What, Condition<SeasonFirstSay>>> = {
  first: { id: "what.first", says: "数え始めの日からはじめて（あいだに値の無い日が無い）", risks: ["K01"], evaluate: (i) => yes(i.what === "first") },
  run: { id: "what.run", says: "数え始めの日からはじめて 3 日続いた（ちょうど 3 日目）", risks: ["K01"], evaluate: (i) => yes(i.what === "run") },
  ago: { id: "what.ago", says: "前に当てはまった日から 14 日以上あいた", risks: ["K01"], evaluate: (i) => yes(i.what === "ago") },
};
const md = (d: string | null): Record<string, Slot> => (d === null ? {} : { m: +d.slice(5, 7), d: +d.slice(8, 10) });
const rule = (id: string, conditions: Condition<SeasonFirstSay>[], text: string): Rule => ({
  id: `season.first.${id}`,
  version: 1,
  mainIndicator: "day.first",
  conditions,
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind: (i) => ({ n: i.days, never: i.never, unknown: i.unknown, ...md(i.last) }),
  evidence: (i) => [`season.first:${i.line}`],
  fallbackIds: [],
  tests: ["test/words/season-first.test.ts"],
});
const each = (piece: string, text: (l: (typeof LINES)[FirstLineId], w: What) => string): readonly Rule[] => IDS.flatMap((id) => WHATS.map((w) => rule(`${piece}.${id}.${w}`, [isLine(id), IS[w]], text(LINES[id], w))));

const LEAD: Readonly<Record<What, (season: string) => string>> = { first: (s) => `昨日は、${s}`, run: (s) => `昨日で、${s}`, ago: () => "昨日は、" };
const POINT: Readonly<Record<What, (name: string) => string>> = { first: (n) => `はじめての${n}`, run: (n) => `はじめて${n}が{n}日続いた`, ago: (n) => `{n}日ぶりの${n}` };
const BASIS: Readonly<Record<What, (l: (typeof LINES)[FirstLineId]) => string>> = {
  first: (l) => `点＝1978年からの、年ごとのはじめての${nameOf(l)}`,
  run: (l) => `${l.def ? `${l.name}は${l.def}の日・` : ""}${l.since}から数えた`,
  ago: (l) => `前の${nameOf(l)}は{m}月{d}日`,
};
export const SEASON_FIRST_LEAD = each("lead", (l, w) => LEAD[w](l.season));
export const SEASON_FIRST_POINT = each("point", (l, w) => POINT[w](l.name));
export const SEASON_FIRST_BASIS = each("basis", (l, w) => BASIS[w](l));

type Gap = SeasonFirstSay["gap"];
const GAP: Readonly<Record<Gap, { says: string; text: string }>> = {
  none: { says: "図に置けない年は無い", text: "" },
  never: { says: "図に置けない、起きなかった年がある", text: "無かった年が{never}年" },
  unknown: { says: "図に置けない、値の無い日があって分からない年がある", text: "値が欠けて分からない年が{unknown}年" },
  both: { says: "図に置けない、起きなかった年と分からない年がある", text: "無かった年が{never}年・値が欠けて分からない年が{unknown}年" },
};
const gapIs = (g: Gap): Condition<SeasonFirstSay> => ({ id: `gap.${g}`, says: GAP[g].says, risks: ["K01"], evaluate: (i) => yes(i.gap === g) });
const QUICK: Condition<SeasonFirstSay> = { id: "quick.yes", says: "昨日の値が速報", risks: ["K06"], evaluate: (i) => yes(i.quick) };
const TABLE: Condition<SeasonFirstSay> = { id: "quick.no", says: "昨日の値は気象庁の表の値", risks: ["K06"], evaluate: (i) => yes(!i.quick) };
const QUICK_TEXT = "昨日の値は速報値";
/** 根拠の行の 2 行目：点の無い年と、速報の印。どちらも無ければ言わない。 */
export const SEASON_FIRST_NOTE: readonly Rule[] = [
  rule("note.quick", [gapIs("none"), QUICK], QUICK_TEXT),
  ...(["never", "unknown", "both"] as const).flatMap((g) => [rule(`note.${g}`, [gapIs(g), TABLE], GAP[g].text), rule(`note.${g}.quick`, [gapIs(g), QUICK], `${GAP[g].text}・${QUICK_TEXT}`)]),
];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Stated<OnDay<SeasonFirstSay>>): Said | null => sayState(ids, byId, s);
};
const [LEAD_OF, POINT_OF, BASIS_OF, NOTE_OF] = [sayer(SEASON_FIRST_LEAD), sayer(SEASON_FIRST_POINT), sayer(SEASON_FIRST_BASIS), sayer(SEASON_FIRST_NOTE)];
/** 主文の前置き（「昨日は、今季」）。 */
export const seasonFirstLeadSaid = (s: Stated<OnDay<SeasonFirstSay>>): Said | null => LEAD_OF(s);
/** 主文の言いたいこと（「はじめての冬日」）。 */
export const seasonFirstPointSaid = (s: Stated<OnDay<SeasonFirstSay>>): Said | null => POINT_OF(s);
export const seasonFirstBasisSaid = (s: Stated<OnDay<SeasonFirstSay>>): Said | null => BASIS_OF(s);
export const seasonFirstNoteSaid = (s: Stated<OnDay<SeasonFirstSay>>): Said | null => NOTE_OF(s);
