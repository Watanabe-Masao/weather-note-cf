// 言葉：雨の降り方（shared/claims/rainShape.ts の主張）。画面にはまだつながない。
// 1 つの話は、時間の形 1 文と、量の寄り方 0〜1 文（rainShapeWords）。形の言葉は状態ごとに 1 つで、互いに排他。
// 予報は「見込み」で終え、時刻に「ごろ」を付ける。観測は過ぎた形で言い切る。観測と予報の両方を使う日は、終わりに「◯時からは見込み」と添える。
// 「やむ」と言うのは、間の時間が全部降っていないと確かなときだけ（予報の 0mm、観測の「--」）。0.5mm 未満の雨が残るなら「弱まる」。
// 気象庁の「時々雨」「一時雨」とは言わない（段階5：時々雨との一致は 55 例中 13 例。shared/wpe/assets.ts の claimsNot）。
import type { Edge, HourSpan, RainLean, RainShape, RainState } from "../claims/rainShape";
import { type Said, say, sayNumber, type Slot } from "../said";
import { TH } from "../weatherThresholds";
import { type Condition, type FormKey, sayOneOf, type WordContext, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type I = RainShape;
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const MM = TH.hourRainLikely.value;
const mm = (v: number) => say`${sayNumber(v, 1)}mm`;

/** 時刻：24 時を超えたら翌日の時刻。始まりの 24 時は「翌 0 時」、終わりの 24 時は「24時」。 */
const startAt = (h: number) => (h >= 24 ? say`翌日の${h - 24}時` : say`${h}時`);
const endAt = (h: number) => (h > 24 ? say`翌日の${h - 24}時` : say`${h}時`);
/** 予報の時刻には「ごろ」：始まりはその後の 1 時間、終わりはその前の 1 時間が予報なら付ける。 */
const goroS = (i: I, h: number) => (h >= i.nowH ? say`ごろ` : say``);
const goroE = (i: I, h: number) => (h > i.nowH ? say`ごろ` : say``);
const slot = (h: number) => say`${startAt(h)}台`;
/** まとまりの言い方：1 時間は「15時台」、2 時間以上は「14時から16時ごろ」。 */
const at = (i: I, x: HourSpan) => (x.e - x.s === 1 ? slot(x.s) : say`${startAt(x.s)}から${endAt(x.e)}${goroE(i, x.e)}`);

const on = (e: Edge, b: Edge["beyond"]) => e.touch && e.beyond === b;
/** 雨の始まり：端の外から続いていれば、対象の時間の始まりを「降り始め」と言わない。 */
const from = (i: I): Said => {
  const s = i.runs[0]!.s;
  if (on(i.start, "wet")) return s === i.nowH ? say`いまから` : s % 24 === 0 ? say`前の日から` : say`${startAt(s)}より前から`;
  if (on(i.start, "unknown")) return say`少なくとも${startAt(s)}から`;
  return say`${startAt(s)}${goroS(i, s)}から`;
};
/** 雨の終わり：端の外へ続いていれば、対象の時間の終わりを「やむ時刻」と言わない。 */
const until = (i: I): Said => {
  const e = i.runs.at(-1)!.e;
  if (on(i.end, "wet")) return e % 24 === 0 ? say`日付が変わっても` : say`${endAt(e)}より後も`;
  if (on(i.end, "unknown")) return say`少なくとも${endAt(e)}まで`;
  return say`${endAt(e)}${goroE(i, e)}まで`;
};
const when = (i: I) => (i.daytime ? say`日中は` : i.runs.length === 1 && i.runs[0]!.e - i.runs[0]!.s === 1 && !open(i) ? say`${slot(i.runs[0]!.s)}に` : say`${from(i)}${until(i)}`);
const open = (i: I) => (i.start.touch && i.start.beyond !== "dry") || (i.end.touch && i.end.beyond !== "dry");
/** いま降っている雨の続き（予報だけの時間で、直前の観測が雨）。 */
const goingOn = (i: I) => i.by === "forecast" && i.runs[0]?.s === i.nowH && on(i.start, "wet");
const gapOf = (i: I): HourSpan => ({ s: i.runs[0]!.e, e: i.runs[1]!.s });
const pairA = (i: I) => (i.start.touch && i.start.beyond !== "dry" ? say`${endAt(i.runs[0]!.e)}${goroE(i, i.runs[0]!.e)}まで` : at(i, i.runs[0]!));
const pairB = (i: I) => (i.end.touch && i.end.beyond !== "dry" ? say`${startAt(i.runs[1]!.s)}${goroS(i, i.runs[1]!.s)}から` : at(i, i.runs[1]!));

const formOf = (i: I): FormKey => (i.by === "forecast" ? "forecast" : i.by === "both" ? (i.provisional ? "outlookProvisional" : "outlook") : i.provisional ? "observedProvisional" : "observed");
const PROV = "（速報値を含む）";
/** 言い方：観測・予報・両方（観測と予報の境の時刻を添える）。 */
const forms = (observed: string, forecast: string, both: string) => ({
  observed,
  observedProvisional: `${observed}${PROV}`,
  forecast,
  outlook: `${both}（{now}時からは見込み）`,
  outlookProvisional: `${both}（{now}時からは見込み、速報値を含む）`,
});
/** 寄り方の言い方：観測と予報の両方を使う日は、形の文が境の時刻を言うので「見込みを含む」とだけ添える。 */
const leanForms = (observed: string, forecast: string, both: string) => ({ ...forms(observed, forecast, both), outlook: `${both}（見込みを含む）`, outlookProvisional: `${both}（見込みと速報値を含む）` });
const evidence = (i: I) => [`rainShape@${i.station}:${i.date} ${i.frame.s}..${i.frame.e}`];
const SAME: Condition<I> = { id: "date.base", says: "主張の日が基準日と同じ（時刻は基準日の 0 時から数える）", risks: ["K07"], evaluate: (i, c) => yes(i.date === c.baseDate) };

interface Spec {
  id: string;
  conditions: Condition<I>[];
  forms: WordRule<I>["forms"];
  bind: (i: I) => Record<string, Slot>;
}
const rule = (r: Spec): WordRule<I> => ({
  version: 1,
  mainIndicator: "hour.rain",
  fallbackIds: [],
  formOf,
  evidence,
  tests: ["test/words/rain-shape.test.ts"],
  ...r,
  conditions: [SAME, ...r.conditions],
  bind: (i) => ({ now: i.nowH, ...r.bind(i) }),
});

const state = (s: RainState, says: string): Condition<I> => ({ id: `state.${s}`, says, risks: ["K04", "K15"], evaluate: (i) => yes(i.state === s) });
const now = (want: boolean): Condition<I> => ({ id: want ? "now.wet" : "now.other", says: want ? "いま降っている雨の続き" : "いま降っている雨の続きではない", risks: ["K06"], evaluate: (i) => yes(goingOn(i) === want) });
const cutOff = (want: boolean): Condition<I> => ({ id: want ? "edge.open" : "edge.closed", says: want ? "対象の時間の外へ続く（か、外が分からない）" : "始まりと終わりが対象の時間の中にある", risks: ["K06", "K16"], evaluate: (i) => yes(open(i) === want) });

export const RAIN_SHAPE_WORDS: readonly WordRule<I>[] = [
  rule({ id: "rain.shape.dry", conditions: [state("dry", "全部の時間が分かり、どの 1 時間も合計も 0.5mm 未満")], forms: forms(`${MM}mm 以上の雨は無し`, `${MM}mm 以上の雨の見込みはなし`, `${MM}mm 以上の雨は無し`), bind: () => ({}) }),
  rule({
    id: "rain.shape.weak",
    conditions: [state("weak", "どの 1 時間も 0.5mm 未満だが、合計は 0.5mm 以上")],
    forms: forms(`雨は合計 {total}。どの1時間も ${MM}mm に届かなかった`, `雨は合計 {total} の見込み。どの1時間も ${MM}mm に届かない`, `雨は合計 {total}。どの1時間も ${MM}mm に届かない`),
    bind: (i) => ({ total: mm(i.total) }),
  }),
  rule({ id: "rain.shape.short", conditions: [state("short", "ひとつながりで 3 時間以内。前後の時間に続かない")], forms: forms("{when}、短い雨が降った", "{when}、短い雨の見込み", "{when}、短い雨"), bind: (i) => ({ when: when(i) }) }),
  rule({ id: "rain.shape.run", conditions: [state("run", "ひとつながりで 6 時間未満（短いとは言えない）"), cutOff(false)], forms: forms("{when}、雨が降った", "{when}、雨の見込み", "{when}、雨"), bind: (i) => ({ when: when(i) }) }),
  rule({ id: "rain.shape.run.now", conditions: [state("run", "ひとつながりで 6 時間未満"), cutOff(true), now(true)], forms: { forecast: "いま降っている雨は、{until}続く見込み" }, bind: (i) => ({ until: until(i) }) }),
  rule({ id: "rain.shape.run.open", conditions: [state("run", "ひとつながりで 6 時間未満（対象の時間の中で）"), cutOff(true), now(false)], forms: forms("{when}、雨が続いた", "{when}、雨が続く見込み", "{when}、雨"), bind: (i) => ({ when: when(i) }) }),
  rule({ id: "rain.shape.long", conditions: [state("long", "ひとつながりで 6 時間以上"), now(false)], forms: forms("{when}、降り続いた", "{when}、降り続く見込み", "{when}、降り続く雨"), bind: (i) => ({ when: when(i) }) }),
  rule({ id: "rain.shape.long.now", conditions: [state("long", "ひとつながりで 6 時間以上"), now(true)], forms: { forecast: "いま降っている雨は、{until}降り続く見込み" }, bind: (i) => ({ until: until(i) }) }),
  rule({
    id: "rain.shape.pause",
    conditions: [state("pause", "つながりが 2 つで、間は 1〜2 時間")],
    forms: forms("{when}雨で、{gap}にいったん{past}", "{when}雨で、{gap}にいったん{stop}見込み", "{when}雨。{gap}にいったん{stop}"),
    bind: (i) => ({ when: when(i), gap: at(i, gapOf(i)), stop: i.gapsZero ? say`やむ` : say`弱まる`, past: i.gapsZero ? say`やんだ` : say`弱まった` }),
  }),
  rule({ id: "rain.shape.twice", conditions: [state("twice", "つながりが 2 つで、間は 3 時間以上")], forms: forms("{a}と、{b}の2回、雨が降った", "{a}と、{b}の2回、雨の見込み", "{a}と、{b}の2回、雨"), bind: (i) => ({ a: pairA(i), b: pairB(i) }) }),
  rule({
    id: "rain.shape.onoff",
    conditions: [state("onoff", "つながりが 3 つ以上（間は 1 時間以上）")],
    forms: forms("{when}、降ったり{stop}した", "{when}、降ったり{stop}の見込み", "{when}、降ったり{stop}"),
    bind: (i) => ({ when: when(i), stop: i.gapsZero ? say`やんだり` : say`弱まったり` }),
  }),
  rule({
    id: "rain.shape.part",
    conditions: [state("part", "値の無い時間がある（形も寄り方も言わない）")],
    forms: forms(`分かっている {known}時間のうち、${MM}mm 以上の雨は {wet}時間`, `分かっている {known}時間のうち、${MM}mm 以上の雨の見込みは {wet}時間`, `分かっている {known}時間のうち、${MM}mm 以上の雨は {wet}時間`),
    bind: (i) => ({ known: i.known, wet: i.wet }),
  }),
];

const lean = (k: RainLean, says: string): Condition<I> => ({ id: `lean.${k}`, says, risks: ["K05", "K15"], evaluate: (i) => yes(i.leans[k] != null) });
const leanBind = (k: RainLean) => (i: I) => ({ at: at(i, i.leans[k]!.spans[0]!), mm: mm(i.leans[k]!.mm) });

export const RAIN_LEAN_WORDS: readonly WordRule<I>[] = [
  rule({ id: "rain.lean.even", conditions: [lean("even", "ひとつながりで 4 時間以上、いちばん多い時間と少ない時間の差が、真ん中の値の 4 割か 1mm まで")], forms: leanForms("1時間に {about} 前後の雨が続いた", "1時間に {about} 前後の雨が続く見込み", "1時間に {about} 前後の雨"), bind: (i) => ({ about: mm(i.leans.even!.mm) }) }),
  rule({ id: "rain.lean.rise", conditions: [lean("rise", "一度も弱まらずに 2 倍以上になり、1 時間で跳ねない")], forms: leanForms("だんだん強まり、{at}がいちばん強かった（1時間に {mm}）", "だんだん強まり、{at}がいちばん強い見込み（1時間に {mm}）", "だんだん強まり、{at}がいちばん強い（1時間に {mm}）"), bind: leanBind("rise") }),
  rule({ id: "rain.lean.fall", conditions: [lean("fall", "一度も強まらずに半分以下になり、1 時間で跳ねない")], forms: leanForms("{at}がいちばん強く（1時間に {mm}）、だんだん弱まった", "{at}がいちばん強く（1時間に {mm}）、だんだん弱まる見込み", "{at}がいちばん強く（1時間に {mm}）、だんだん弱まる"), bind: leanBind("fall") }),
  rule({ id: "rain.lean.hour", conditions: [lean("hour", "1 時間に全体の半分以上、ほかの時間はその半分以下")], forms: leanForms("{at}に集中して降った（{mm}）", "{at}に集中して降る見込み（{mm}）", "{at}に集中（{mm}）"), bind: leanBind("hour") }),
  rule({ id: "rain.lean.burst", conditions: [lean("burst", "続く 3 時間に全体の 7 割以上、ほかの時間はいちばん強い時間の半分以下")], forms: leanForms("{at}に集中して降った（全体の7割以上）", "{at}に集中して降る見込み（全体の7割以上）", "{at}に集中（全体の7割以上）"), bind: leanBind("burst") }),
  rule({
    id: "rain.lean.twoPeaks",
    conditions: [lean("twoPeaks", "同じくらい強い所が 2 つあり、間で半分未満に弱まる")],
    forms: leanForms("強まったのは、{at}と{b}の2回", "強まるのは、{at}と{b}の2回の見込み", "強まるのは、{at}と{b}の2回"),
    bind: (i) => ({ ...leanBind("twoPeaks")(i), b: at(i, i.leans.twoPeaks!.spans[1]!) }),
  }),
  rule({ id: "rain.lean.peak", conditions: [lean("peak", "いちばん強い時間の 7 割以上の時間が 1 か所にまとまり、雨の時間の半分まで")], forms: leanForms("ピークは{at}だった（1時間に最大 {mm}）", "ピークは{at}の見込み（1時間に最大 {mm}）", "ピークは{at}（1時間に最大 {mm}）"), bind: leanBind("peak") }),
];

const byId = (xs: readonly WordRule<I>[]): ReadonlyMap<string, WordRule<I>> => new Map(xs.map((r) => [r.id, r]));
export const RAIN_SHAPE_BY_ID = byId(RAIN_SHAPE_WORDS);
export const RAIN_LEAN_BY_ID = byId(RAIN_LEAN_WORDS);
/** 寄り方を言う順：成り立つもののうち先の 1 つだけ。順は上の台帳の並び（主張の RAIN_LEANS と同じことは試験 RS20 が見る）。 */
export const RAIN_LEAN_ORDER = RAIN_LEAN_WORDS.map((r) => r.id);

/** 降り方の話：形 1 文と、寄り方 0〜1 文。形が言えなければ空。 */
export function rainShapeWords(i: RainShape, ctx: WordContext): Said[] {
  const a = sayOneOf([...RAIN_SHAPE_BY_ID.keys()], RAIN_SHAPE_BY_ID, i, ctx);
  if (a.kind !== "accepted") return [];
  const b = sayOneOf(RAIN_LEAN_ORDER, RAIN_LEAN_BY_ID, i, ctx);
  return b.kind === "accepted" ? [a.said, b.said] : [a.said];
}
