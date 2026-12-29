// 言葉：いつもと違う時間に出た日の札（12/29 渡辺さん「2℃以上違う日だけ出す」）。
// 主張：札の側（shared/claims/edgeTimeCard.ts）が決めた値・時刻・時間帯と、重さの段の名前（card）だけを読む。ここは数えない・比べない。
// 主文は、前置き（lead）と言いたいこと（point）の 2 つに分けて渡す（shared/words/sinceRank.ts と同じ）。
// 「朝」は 0〜9 時、「日中」は 9〜18 時（気象庁の予報の最低・最高の時間帯）。根拠の行に時刻を書く。わけは言わない。
import type { EdgeTimeSay } from "../claims/edgeTimeCard";
import { type Said, sayNumber, type Slot } from "../said";
import type { OnDay } from "../stated";
import type { EdgeTimeWeighed } from "../weight/edgeTimeCard";
import type { Weighed } from "../weighed";
import { type Condition, type FormKey, sayWeighed, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type Rule = WordRule<EdgeTimeWeighed>;
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const CARD: Condition<EdgeTimeWeighed> = { id: "card", says: "時間帯の中の値との差が重さの線以上（札に出す）", risks: ["K10"], evaluate: (i) => yes(i.weight.card) };
const item = (k: EdgeTimeSay["item"]): Condition<EdgeTimeWeighed> => ({ id: `item.${k}`, says: k === "max" ? "最高が日中の外で出た" : "最低が朝の外で出た", risks: ["K04"], evaluate: (i) => yes(i.item === k) });
const clock = (k: EdgeTimeSay["clock"]): Condition<EdgeTimeWeighed> => ({ id: `clock.${k}`, says: k === "sharp" ? "ちょうどの時刻" : "分のある時刻", risks: ["K06"], evaluate: (i) => yes(i.clock === k) });
const bind = (i: EdgeTimeWeighed): Record<string, Slot> => ({ v: sayNumber(i.v, 1, "℃"), inside: sayNumber(i.inside, 1, "℃"), hour: i.hour, minute: i.minute, from: i.from, to: i.to });
const rule = (id: string, conditions: Condition<EdgeTimeWeighed>[], text: string): Rule => ({
  id: `edge.time.card.${id}`,
  version: 1,
  mainIndicator: "day.edgeTime",
  conditions: [CARD, ...conditions],
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind,
  evidence: (i) => [`edge.time.card:${i.item}`],
  fallbackIds: [],
  tests: ["test/data/edge-time-card.test.ts"],
});

export const EDGE_TIME_LEAD: readonly Rule[] = [rule("lead.max", [item("max")], "昨日の最高{v}は、日中ではなく"), rule("lead.min", [item("min")], "昨日の最低{v}は、朝ではなく")];
export const EDGE_TIME_POINT: readonly Rule[] = [rule("point.sharp", [clock("sharp")], "{hour}時ごろに出た"), rule("point.past", [clock("past")], "{hour}時{minute}分ごろに出た")];
export const EDGE_TIME_INSIDE: readonly Rule[] = [
  rule("inside.max", [item("max")], "日中（{from}〜{to}時）でいちばん高かったのは{inside}"),
  rule("inside.min", [item("min")], "朝（{from}〜{to}時）でいちばん低かったのは{inside}"),
];
export const EDGE_TIME_LINE: readonly Rule[] = [rule("line", [], "線＝10分ごとの気温（速報値）")];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Weighed<OnDay<EdgeTimeWeighed>>): Said | null => sayWeighed(ids, byId, s);
};
const [LEAD_OF, POINT_OF, INSIDE_OF, LINE_OF] = [sayer(EDGE_TIME_LEAD), sayer(EDGE_TIME_POINT), sayer(EDGE_TIME_INSIDE), sayer(EDGE_TIME_LINE)];
/** 主文の前置き（「昨日の最低7.9℃は、朝ではなく」）。 */
export const edgeTimeLeadSaid = (s: Weighed<OnDay<EdgeTimeWeighed>>): Said | null => LEAD_OF(s);
/** 主文の言いたいこと（「23時38分ごろに出た」）。 */
export const edgeTimePointSaid = (s: Weighed<OnDay<EdgeTimeWeighed>>): Said | null => POINT_OF(s);
/** 根拠の行：時間帯の中のいちばんの値。 */
export const edgeTimeInsideSaid = (s: Weighed<OnDay<EdgeTimeWeighed>>): Said | null => INSIDE_OF(s);
/** 根拠の行：図の線が何か。 */
export const edgeTimeLineSaid = (s: Weighed<OnDay<EdgeTimeWeighed>>): Said | null => LINE_OF(s);
