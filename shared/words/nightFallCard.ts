// 言葉：夜の冷え方の札（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）。
// 主張：札の側（shared/claims/nightFallCard.ts）が決めた下がり・時刻・前の夜のいちばんを読むだけ。ここは数えない・比べない。わけは言わない。
// 主文は、前置き（lead）と言いたいこと（point）の 2 つに分けて渡す（shared/words/sinceRank.ts と同じ）。
import type { NightFallSay } from "../claims/nightFallCard";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type FormKey, sayState, type WordRule } from "./rule";

type Rule = WordRule<NightFallSay>;
const bind = (i: NightFallSay): Record<string, Slot> => ({ fall: sayNumber(i.fall, 1, "℃"), from: i.from, hour: i.hour, nights: i.nights, before: sayNumber(i.before, 1, "℃"), day: say`${+i.beforeDate.slice(5, 7)}/${+i.beforeDate.slice(8, 10)}` });
const rule = (id: string, text: string): Rule => ({
  id: `night.fall.card.${id}`,
  version: 1,
  mainIndicator: "hour.temp",
  conditions: [],
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind,
  evidence: () => ["night.fall.card"],
  fallbackIds: [],
  tests: ["test/data/night-fall-card.test.ts"],
});
export const NIGHT_FALL_LEAD: readonly Rule[] = [rule("lead", "昨日{from}時から今朝{hour}時までの下がりは{fall}で、")];
export const NIGHT_FALL_POINT: readonly Rule[] = [rule("point", "前の{nights}日のどの夜よりも大きい")];
export const NIGHT_FALL_BEFORE: readonly Rule[] = [{ ...rule("before", "前の{nights}日でいちばん大きい下がりは、{day}の夜の{before}"), version: 2 }];
export const NIGHT_FALL_LINE: readonly Rule[] = [rule("line", "線＝1時間ごとの気温（速報値）")];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Stated<OnDay<NightFallSay>>): Said | null => sayState(ids, byId, s);
};
const [LEAD_OF, POINT_OF, BEFORE_OF, LINE_OF] = [sayer(NIGHT_FALL_LEAD), sayer(NIGHT_FALL_POINT), sayer(NIGHT_FALL_BEFORE), sayer(NIGHT_FALL_LINE)];
/** 主文の前置き（「昨日17時から今朝7時までの下がりは11.4℃で、」）。 */
export const nightFallLeadSaid = (s: Stated<OnDay<NightFallSay>>): Said | null => LEAD_OF(s);
/** 主文の言いたいこと（「前の30日のどの夜よりも大きい」）。 */
export const nightFallPointSaid = (s: Stated<OnDay<NightFallSay>>): Said | null => POINT_OF(s);
/** 根拠の行：前の夜でいちばん大きい下がり。 */
export const nightFallBeforeSaid = (s: Stated<OnDay<NightFallSay>>): Said | null => BEFORE_OF(s);
/** 根拠の行：図の線が何か。 */
export const nightFallLineSaid = (s: Stated<OnDay<NightFallSay>>): Said | null => LINE_OF(s);
