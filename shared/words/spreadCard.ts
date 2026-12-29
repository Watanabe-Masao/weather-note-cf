// 言葉：寒暖差・日照・湿りの端の日の札（12/29 渡辺さん「どの日よりも上か下の日だけ出す」）。
// 主張：札の側（shared/claims/spreadCard.ts）が決めた項目・側・値だけを読む。ここは数えない・比べない。わけは言わない。
// 「この時季」は同じ月日の前後 15 日だけの呼び名（12/26 渡辺さん）。いつも「最近5年の」を付ける。
import type { SpreadSay } from "../claims/spreadCard";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";

type Rule = WordRule<SpreadSay>;
const md = (d: string): Said => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const bind = (i: SpreadSay): Record<string, Slot> => ({ v: sayNumber(i.v, 1), days: i.days, from: md(i.from), to: md(i.to) });
const item = (k: SpreadSay["item"]): Condition<SpreadSay> => ({ id: `item.${k}`, says: `項目が ${k}`, risks: ["K04"], evaluate: (i) => (i.item === k ? "satisfied" : "violated") });
const side = (k: SpreadSay["side"]): Condition<SpreadSay> => ({ id: `side.${k}`, says: k === "high" ? "大きい側の端" : "小さい側の端", risks: ["K04"], evaluate: (i) => (i.side === k ? "satisfied" : "violated") });
const rule = (id: string, conditions: Condition<SpreadSay>[], text: string): Rule => ({
  id: `spread.card.${id}`,
  version: 1,
  mainIndicator: "day.spread",
  conditions,
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind,
  evidence: (i) => [`spread.card:${i.item}.${i.side}`],
  fallbackIds: [],
  tests: ["test/data/spread-card.test.ts"],
});
export const SPREAD_LEAD: readonly Rule[] = [
  rule("lead.range", [item("range")], "昨日の最高と最低の差{v}℃は、最近5年のこの時季の"),
  rule("lead.sun", [item("sun")], "昨日の日照{v}時間は、最近5年のこの時季の"),
  rule("lead.dew", [item("dew")], "昨日の空気は、最近5年のこの時季の"),
];
export const SPREAD_POINT: readonly Rule[] = [
  rule("point.range.high", [item("range"), side("high")], "どの日よりも大きい"),
  rule("point.range.low", [item("range"), side("low")], "どの日よりも小さい"),
  rule("point.sun.high", [item("sun"), side("high")], "どの日よりも長い"),
  rule("point.dew.high", [item("dew"), side("high")], "どの日よりも湿っていた"),
  rule("point.dew.low", [item("dew"), side("low")], "どの日よりも乾いていた"),
];
export const SPREAD_BASIS: readonly Rule[] = [
  rule("basis.range", [item("range")], "点＝最近5年の{from}〜{to}の、日ごとの最高と最低の差（{days}日）"),
  rule("basis.sun", [item("sun")], "点＝最近5年の{from}〜{to}の、日ごとの日照時間（{days}日）"),
  rule("basis.dew", [item("dew")], "点＝最近5年の{from}〜{to}の、日ごとの露点の平均（{days}日）。低いほど空気の水分が少ない"),
];
const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Stated<OnDay<SpreadSay>>): Said | null => sayState(ids, byId, s);
};
const [LEAD_OF, POINT_OF, BASIS_OF] = [sayer(SPREAD_LEAD), sayer(SPREAD_POINT), sayer(SPREAD_BASIS)];
export const spreadLeadSaid = (s: Stated<OnDay<SpreadSay>>): Said | null => LEAD_OF(s);
export const spreadPointSaid = (s: Stated<OnDay<SpreadSay>>): Said | null => POINT_OF(s);
export const spreadBasisSaid = (s: Stated<OnDay<SpreadSay>>): Said | null => BASIS_OF(s);
