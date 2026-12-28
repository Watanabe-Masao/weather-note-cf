// 言葉：「今月の雨」の札に添える 1 行（12/28 渡辺さん「3つとも作る」、見本「12/1〜27 の雨の日の数は、1978 年からの 49 年でいちばん多い」）。
// 主張：shared/claims/monthRainRankCard.ts が決めた側・順位・年の数だけを読む。ここは数えない・比べない。
// 決めたこと：
//   - 年の数は、比べた年だけ（今年を含む）。値の無い日があって比べなかった年は、別の行で数を言う。
//   - 同じ日数の年があれば、その数を添える。「記録」「異常」とは言わない。
import type { MonthRainRankSay } from "../claims/monthRainRankCard";
import type { Said } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type Rule = WordRule<MonthRainRankSay>;
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const SIDES = { high: "多い", low: "少ない" } as const;
const side = (s: MonthRainRankSay["side"]): Condition<MonthRainRankSay> => ({ id: `side.${s}`, says: `雨の日の数の、${SIDES[s]}方の順位`, risks: ["K10"], evaluate: (i) => yes(i.side === s) });
const place = (p: MonthRainRankSay["place"]): Condition<MonthRainRankSay> => ({ id: `place.${p}`, says: p === "top" ? "いちばん" : "2 番目より下", risks: ["K10"], evaluate: (i) => yes(i.place === p) });
const tie = (t: MonthRainRankSay["tie"]): Condition<MonthRainRankSay> => ({ id: `tie.${t}`, says: t === "tied" ? "同じ日数の年がほかにある" : "同じ日数の年は無い", risks: ["K10"], evaluate: (i) => yes(i.tie === t) });
const PART: Condition<MonthRainRankSay> = { id: "whole.part", says: "値の無い日があって比べなかった年がある", risks: ["K04"], evaluate: (i) => yes(i.whole === "part") };
const rule = (id: string, conditions: Condition<MonthRainRankSay>[], text: string): Rule => ({
  id: `month.rainRank.${id}`,
  version: 1,
  mainIndicator: "month.rainDays.rank",
  conditions,
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind: (i) => ({ m: +i.to.slice(5, 7), d: +i.to.slice(8, 10), n: i.rank, same: i.same, years: i.years, left: i.left }),
  evidence: (i) => [`month.rainRank:${i.side}`],
  fallbackIds: [],
  tests: ["test/data/month-rain-rank.test.ts"],
});
const HEAD = "{m}/1〜{d}の雨の日の数は、1978年からの{years}年で";
const TIED = "（同じ日数の年がほかに{same}年）";
export const MONTH_RAIN_RANK_MAIN: readonly Rule[] = (["high", "low"] as const).flatMap((s) => [
  rule(`${s}.top`, [side(s), place("top"), tie("alone")], `${HEAD}いちばん${SIDES[s]}`),
  rule(`${s}.top.tied`, [side(s), place("top"), tie("tied")], `${HEAD}いちばん${SIDES[s]}${TIED}`),
  rule(`${s}.below`, [side(s), place("below"), tie("alone")], `${HEAD}{n}番目に${SIDES[s]}`),
  rule(`${s}.below.tied`, [side(s), place("below"), tie("tied")], `${HEAD}{n}番目に${SIDES[s]}${TIED}`),
]);
export const MONTH_RAIN_RANK_LEFT: readonly Rule[] = [rule("left", [PART], "値の無い日がある{left}年は比べていない")];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Stated<OnDay<MonthRainRankSay>>): Said | null => sayState(ids, byId, s);
};
const [MAIN_OF, LEFT_OF] = [sayer(MONTH_RAIN_RANK_MAIN), sayer(MONTH_RAIN_RANK_LEFT)];
export const monthRainRankSaid = (s: Stated<OnDay<MonthRainRankSay>>): Said | null => MAIN_OF(s);
export const monthRainRankLeftSaid = (s: Stated<OnDay<MonthRainRankSay>>): Said | null => LEFT_OF(s);
