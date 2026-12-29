// 言葉：雨の降り方の札（12/29 渡辺さん「この形と条件で作る」）。
// 主張：札の側（shared/claims/rainShapeCard.ts）が決めた寄り方・時間・量と、重さの段の名前（card）だけを読む。ここは数えない・比べない。
// 主文は、前置き（lead）と言いたいこと（point）の 2 つに分けて渡す（shared/words/sinceRank.ts と同じ）。いちばん多い 1 時間の量は、図の字（shared/words/plotDay.ts）が言う。
// 根拠の行の、降り始めからやむまでの文は、降り方の言葉（shared/words/rainShape.ts）のまま。その日の速報値を使ったことも、その文が言う。
import type { RainLean, RainShape } from "../claims/rainShape";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import type { RainShapeWeighed } from "../weight/rainShapeCard";
import type { Weighed } from "../weighed";
import { RAIN_SHAPE_BY_ID, rainSpanSaid } from "./rainShape";
import { type Condition, type FormKey, sayState, sayWeighed, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type Rule = WordRule<RainShapeWeighed>;
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const mm = (v: number): Said => say`${sayNumber(v, 1)}mm`;
const CARD: Condition<RainShapeWeighed> = { id: "card", says: "昨日の雨の量が重さの線以上（札に出す）", risks: ["K10"], evaluate: (i) => yes(i.weight.card) };
const lean = (k: RainLean, says: string): Condition<RainShapeWeighed> => ({ id: `lean.${k}`, says, risks: ["K04"], evaluate: (i) => yes(i.lean === k) });
const bind = (i: RainShapeWeighed): Record<string, Slot> => ({ total: mm(i.total), mm: mm(i.mm), at: rainSpanSaid(i.at), next: i.next === null ? say`` : rainSpanSaid(i.next) });
const rule = (id: string, conditions: Condition<RainShapeWeighed>[], text: string): Rule => ({
  id: `rain.shape.card.${id}`,
  version: 1,
  mainIndicator: "hour.rain",
  conditions: [CARD, ...conditions],
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind,
  evidence: (i) => [`rain.shape.card:${i.lean}`],
  fallbackIds: [],
  tests: ["test/data/rain-shape-card.test.ts"],
});

export const RAIN_SHAPE_CARD_LEAD: readonly Rule[] = [rule("lead", [], "昨日の雨{total}は、")];
export const RAIN_SHAPE_CARD_POINT: readonly Rule[] = [
  rule("point.even", [lean("even", "どの時間も同じくらいの強さで続いた")], "1時間に{mm}前後で降り続いた"),
  rule("point.rise", [lean("rise", "だんだん強まった")], "だんだん強まり、{at}がいちばん強かった"),
  rule("point.fall", [lean("fall", "だんだん弱まった")], "{at}がいちばん強く、だんだん弱まった"),
  rule("point.hour", [lean("hour", "1 時間に集中")], "{at}に集中"),
  rule("point.burst", [lean("burst", "3 時間までに集中")], "{at}に集中"),
  rule("point.twoPeaks", [lean("twoPeaks", "2 回強まった")], "{at}と{next}の2回強まった"),
  rule("point.peak", [lean("peak", "ピークが 1 つ")], "{at}がピーク"),
];
export const RAIN_SHAPE_CARD_BAR: readonly Rule[] = [rule("bar", [], "棒＝1時間ごとの雨の量")];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Weighed<OnDay<RainShapeWeighed>>): Said | null => sayWeighed(ids, byId, s);
};
const [LEAD_OF, POINT_OF, BAR_OF] = [sayer(RAIN_SHAPE_CARD_LEAD), sayer(RAIN_SHAPE_CARD_POINT), sayer(RAIN_SHAPE_CARD_BAR)];
const SHAPE_IDS = [...RAIN_SHAPE_BY_ID.keys()];
/** 主文の前置き（「昨日の雨28.5mmは、」）。 */
export const rainShapeLeadSaid = (s: Weighed<OnDay<RainShapeWeighed>>): Said | null => LEAD_OF(s);
/** 主文の言いたいこと（「4時から7時がピーク」）。 */
export const rainShapePointSaid = (s: Weighed<OnDay<RainShapeWeighed>>): Said | null => POINT_OF(s);
/** 根拠の行：降り始めからやむまで（「1時から12時まで雨で、10時台にいったん弱まった」）。 */
export const rainShapeBasisSaid = (s: Stated<OnDay<RainShape>>): Said | null => sayState(SHAPE_IDS, RAIN_SHAPE_BY_ID, s);
/** 根拠の行：図の棒が何か。 */
export const rainShapeBarSaid = (s: Weighed<OnDay<RainShapeWeighed>>): Said | null => BAR_OF(s);
