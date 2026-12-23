// 言葉：今日の最高・最低気温は「この時季としては」どの段か（主張 shared/claims/usualTemp.ts）。12/22 渡辺さん「おすすめで」（今日の札の決まり）。
// 段の名前は「ふつう」の正本 USUAL_WORDS（shared/usual.ts）だけを使う。範囲の中の位置を言う記述で、まれさ・異常の判定ではない。
// 言い分け：
// - 確定・予報：どの段も言う（「今日の最高気温は 18.2℃、この時季としては高め」）。
// - 今日ここまで：最高は下限なので、高い側の段（+1 以上）だけ。最低は上限なので、低い側の段（−1 以下）だけ。主語を「ここまでの〜」にする。
// 札に出す線（USUAL_CARD_STEP）はここに置く（選ぶ側で引き直さない）。
// 何もない日の一言（usual.quiet.*）：札が 1 枚も無い日に、最高と最低の両方を確定か予報の値で言えるときだけ言う。
import { type Said, sayNumber } from "../said";
import type { UsualTempClaim } from "../claims/usualTemp";
import { USUAL_WORDS } from "../usual";
import { usualNameOf } from "../wordNames";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type UsualTempInput = Extract<UsualTempClaim, { kind: "ok" }>;

/**
 * 札に出す段（±2＝高め・低め以上。物差しの 10〜90% 点の外）。言葉の境目（事実の判定ではない）。
 * ±1（やや）は真ん中の半分の外なので、ならせば 2 日に 1 日ほど当たり、毎日のように札が出てしまう。季節の中の最高気温の札（SEASON_MIN_STEP = 2）とそろえた。
 */
export const USUAL_CARD_STEP = 2;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<UsualTempInput>;
const NAME = { max: "最高気温", min: "最低気温" } as const;
const c1 = (v: number) => sayNumber(v, 1, "℃");

const SAME: Cond = { id: "today", says: "主張の今日が基準日", risks: ["K07"], evaluate: (i, ctx) => yes(i.today === ctx.baseDate) };
const item = (k: "max" | "min"): Cond => ({ id: `item.${k}`, says: `項目が${NAME[k]}`, risks: ["K15"], evaluate: (i) => yes(i.item === k) });
const WHOLE: Cond = { id: "kind.fixed", says: "値が確定（観測の日の値か予報の日の値）", risks: ["K04", "K05"], evaluate: (i) => yes(i.valueKind === "fixed") };
const SOFAR_HIGH: Cond = { id: "soFar.high", says: "最高が今日ここまでの下限で、段が +1 以上（このあと上がっても段は下がらない）", risks: ["K04", "K05"], evaluate: (i) => yes(i.valueKind === "lower" && i.answer.step >= 1) };
const SOFAR_LOW: Cond = { id: "soFar.low", says: "最低が今日ここまでの上限で、段が −1 以下（このあと下がっても段は上がらない）", risks: ["K04", "K05"], evaluate: (i) => yes(i.valueKind === "upper" && i.answer.step <= -1) };

const formOf = (i: UsualTempInput): FormKey => (i.valueKind !== "fixed" ? "soFar" : i.guarantee === "forecast" ? "forecast" : i.provisional ? "observedProvisional" : "observed");
const evidence = (i: UsualTempInput) => [`day.${i.item}@${i.station}:${i.today}`, `usual.${i.item}@${i.station}:${i.answer.scale.period}`];

const rule = (id: string, k: "max" | "min", conditions: Cond[], forms: Partial<Record<FormKey, string>>): WordRule<UsualTempInput> => ({
  version: 1,
  mainIndicator: `day.${k}`,
  id,
  conditions: [SAME, item(k), ...conditions],
  forms,
  formOf,
  evidence,
  tests: ["test/words/usual-temp.test.ts"],
  fallbackIds: [],
  bind: (i) => ({ v: c1(i.v), word: usualNameOf(i.answer.step) }),
  parts: (i) => ({ step: i.answer.step, side: i.answer.step > 0 ? "high" : i.answer.step < 0 ? "low" : "usual", period: i.answer.scale.period }),
});
const whole = (k: "max" | "min") => {
  const t = `今日の${NAME[k]}は{v}、この時季としては{word}`;
  return { observed: t, observedProvisional: `${t}（速報値）`, forecast: `今日の${NAME[k]}は{v}の予報、この時季としては{word}` };
};

export const USUAL_TEMP_WORDS: readonly WordRule<UsualTempInput>[] = [
  rule("usual.max", "max", [WHOLE], whole("max")),
  rule("usual.max.soFar", "max", [SOFAR_HIGH], { soFar: "ここまでの最高気温は{v}、この時季としてはもう{word}" }),
  rule("usual.min", "min", [WHOLE], whole("min")),
  rule("usual.min.soFar", "min", [SOFAR_LOW], { soFar: "ここまでの最低気温は{v}、この時季としてはもう{word}" }),
];
export const USUAL_TEMP_BY_ID: ReadonlyMap<string, WordRule<UsualTempInput>> = new Map(USUAL_TEMP_WORDS.map((r) => [r.id, r]));
export const USUAL_TEMP_MAIN: readonly string[] = USUAL_TEMP_WORDS.map((r) => r.id);

/** 札に出すか（段が ±USUAL_CARD_STEP 以上）。 */
export const usualCardShown = (r: { kind: string; bindings?: Record<string, string | number> }): boolean =>
  r.kind === "accepted" && typeof r.bindings?.step === "number" && (r.bindings.step >= USUAL_CARD_STEP || r.bindings.step <= -USUAL_CARD_STEP);

// ── 何もない日の一言 ──
export interface UsualQuietInput {
  max: UsualTempInput;
  min: UsualTempInput;
}
type QCond = Condition<UsualQuietInput>;
const Q_SAME: QCond = { id: "today", says: "最高も最低も主張の今日が基準日", risks: ["K07"], evaluate: (i, ctx) => yes(i.max.today === ctx.baseDate && i.min.today === ctx.baseDate) };
const Q_PAIR: QCond = { id: "pair", says: "最高と最低が同じ地点の、最高・最低の組", risks: ["K15"], evaluate: (i) => yes(i.max.item === "max" && i.min.item === "min" && i.max.station === i.min.station) };
const Q_WHOLE: QCond = { id: "kind.fixed", says: "最高も最低も確定（観測の日の値か予報の日の値）。ここまでの値ではふつうの範囲と言えない", risks: ["K04", "K05"], evaluate: (i) => yes(i.max.valueKind === "fixed" && i.min.valueKind === "fixed") };
const Q_USUAL: QCond = { id: "both.usual", says: "最高も最低も段が 0（ふつう）", risks: ["K10"], evaluate: (i) => yes(i.max.answer.step === 0 && i.min.answer.step === 0) };
const inLine = (s: number) => s > -USUAL_CARD_STEP && s < USUAL_CARD_STEP;
const Q_NEAR: QCond = {
  id: "both.inLine.notUsual",
  says: "最高も最低も札の線の内側（段が ±USUAL_CARD_STEP 未満）で、どちらかが 0 でない（両方ふつうの言葉と重ならない）",
  risks: ["K10"],
  evaluate: (i) => yes(inLine(i.max.answer.step) && inLine(i.min.answer.step) && !(i.max.answer.step === 0 && i.min.answer.step === 0)),
};
const qForm = (i: UsualQuietInput): FormKey =>
  i.max.guarantee === "forecast" || i.min.guarantee === "forecast" ? "forecast" : i.max.provisional || i.min.provisional ? "observedProvisional" : "observed";
const quiet = (id: string, conditions: QCond[], t: string): WordRule<UsualQuietInput> => ({
  version: 1,
  mainIndicator: "day.max",
  id,
  conditions: [Q_SAME, Q_PAIR, Q_WHOLE, ...conditions],
  forms: { observed: t, observedProvisional: `${t}（速報値を含む）`, forecast: `予報では、${t}` },
  formOf: qForm,
  evidence: (i) => [...evidence(i.max), ...evidence(i.min)],
  tests: ["test/words/usual-temp.test.ts"],
  fallbackIds: [],
  bind: (i) => ({ wmax: usualNameOf(i.max.answer.step), wmin: usualNameOf(i.min.answer.step), max: c1(i.max.v), min: c1(i.min.v) }),
});
export const USUAL_QUIET_WORDS: readonly WordRule<UsualQuietInput>[] = [
  quiet("usual.quiet.both", [Q_USUAL], "最高も最低も、この時季のふつうの範囲"),
  quiet("usual.quiet.pair", [Q_NEAR], "この時季としては、最高気温は{wmax}、最低気温は{wmin}"),
];
export const USUAL_QUIET_BY_ID: ReadonlyMap<string, WordRule<UsualQuietInput>> = new Map(USUAL_QUIET_WORDS.map((r) => [r.id, r]));
export const USUAL_QUIET_MAIN: readonly string[] = USUAL_QUIET_WORDS.map((r) => r.id);
/** 段の名前が正本の外に出ないことの確かめ用。 */
export const USUAL_TEMP_NAMES = USUAL_WORDS;

/** Worker の札の文：今日の最高・最低気温の、この時季としての段。 */
export const usualTempSaid = (s: Stated<OnDay<UsualTempInput>>): Said | null => sayState(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, s);
