// 言葉：1978 年からの順位（12/28 渡辺さん「3つとも作る」）。
// 主張：順位の札の側（shared/claims/sinceRankCard.ts）が決めた側・順位・比べた月日と、重さの段の名前（near）だけを読む。ここは数えない・比べない。
// 主文は、前置き（lead）と言いたいこと（point）の 2 つに分けて渡す（shared/words/seasonFirst.ts と同じ）。
// 決めたこと：
//   - 比べた月日は「12/1〜12/15では」と日付で言う。見本の「この時季では」は使わない（「この時季」は前後 15 日だけの呼び名：12/26 渡辺さん）。
//   - いつも「1978年から」を付ける。「観測史上」「記録」「異常」とは言わない。
//   - 同じ値の日がほかにあれば「値に並んだ」と言う。
//   - 図の点は年ごとなので、2 番目・3 番目のときは、もっと上の日があった年の数を根拠の行に書く。
import type { SinceRankSay } from "../claims/sinceRankCard";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay } from "../stated";
import type { SinceRankWeighed } from "../weight/sinceRank";
import type { Weighed } from "../weighed";
import { type Condition, type FormKey, sayWeighed, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

type Rule = WordRule<SinceRankWeighed>;
type Kind = "max.high" | "max.low" | "min.high" | "min.low" | "rain.high";
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const KINDS: Readonly<Record<Kind, { word: string; of: string; more: string }>> = {
  "max.high": { word: "高い", of: "いちばん高い最高気温", more: "もっと高い" },
  "max.low": { word: "低い", of: "いちばん低い最高気温", more: "もっと低い" },
  "min.high": { word: "高い", of: "いちばん高い最低気温", more: "もっと高い" },
  "min.low": { word: "低い", of: "いちばん低い最低気温", more: "もっと低い" },
  "rain.high": { word: "多い", of: "いちばん多い一日の雨", more: "もっと多い" },
};
const IDS = Object.keys(KINDS) as Kind[];
const NEAR: Condition<SinceRankWeighed> = { id: "near", says: "順位が重さの線まで（札に出す）", risks: ["K10"], evaluate: (i) => yes(i.weight.near) };
const isKind = (k: Kind): Condition<SinceRankWeighed> => ({ id: `kind.${k}`, says: `${KINDS[k].of}の側の順位`, risks: ["K04"], evaluate: (i) => yes(`${i.item}.${i.side}` === k) });
const place = (p: SinceRankSay["place"]): Condition<SinceRankWeighed> => ({ id: `place.${p}`, says: p === "top" ? "いちばん" : "2 番目より下", risks: ["K10"], evaluate: (i) => yes(i.place === p) });
const tie = (t: SinceRankSay["tie"]): Condition<SinceRankWeighed> => ({ id: `tie.${t}`, says: t === "tied" ? "同じ値の日がほかにある" : "同じ値の日は無い", risks: ["K10"], evaluate: (i) => yes(i.tie === t) });
const gap = (g: SinceRankSay["gap"]): Condition<SinceRankWeighed> => ({ id: `gap.${g}`, says: g === "dry" ? "雨の日が無く、点の無い年がある" : "点の無い年は無い", risks: ["K01"], evaluate: (i) => yes(i.gap === g) });
const note = (n: SinceRankSay["note"], says: string): Condition<SinceRankWeighed> => ({ id: `note.${n}`, says, risks: ["K01", "K06"], evaluate: (i) => yes(i.note === n) });

const md = (d: string): Said => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const bind = (i: SinceRankWeighed): Record<string, Slot> => ({ v: i.item === "rain" ? say`${sayNumber(i.v, 1)}mm` : sayNumber(i.v, 1, "℃"), n: i.rank, from: md(i.from), to: md(i.to), years: i.years, dry: i.dry, missing: i.missing });
const rule = (id: string, conditions: Condition<SinceRankWeighed>[], text: string): Rule => ({
  id: `since.rank.${id}`,
  version: 1,
  mainIndicator: "day.sinceRank",
  conditions: [NEAR, ...conditions],
  forms: { observed: text },
  formOf: (): FormKey => "observed",
  bind,
  evidence: (i) => [`since.rank:${i.item}.${i.side}`],
  fallbackIds: [],
  tests: ["test/data/since-rank-card.test.ts"],
});

export const SINCE_RANK_LEAD: readonly Rule[] = [
  rule("lead.temp", [{ id: "item.temp", says: "気温の順位", risks: ["K04"], evaluate: (i) => yes(i.item !== "rain") }], "昨日の{v}は、{from}〜{to}では1978年から"),
  rule("lead.rain", [{ id: "item.rain", says: "雨の量の順位", risks: ["K04"], evaluate: (i) => yes(i.item === "rain") }], "昨日の雨{v}は、{from}〜{to}では1978年から"),
];
export const SINCE_RANK_POINT: readonly Rule[] = IDS.flatMap((k) => [
  rule(`point.${k}.top`, [isKind(k), place("top"), tie("alone")], `いちばん${KINDS[k].word}`),
  rule(`point.${k}.top.tied`, [isKind(k), place("top"), tie("tied")], `いちばん${KINDS[k].word}値に並んだ`),
  rule(`point.${k}.below`, [isKind(k), place("below"), tie("alone")], `{n}番目に${KINDS[k].word}`),
  rule(`point.${k}.below.tied`, [isKind(k), place("below"), tie("tied")], `{n}番目に${KINDS[k].word}値に並んだ`),
]);
export const SINCE_RANK_BASIS: readonly Rule[] = IDS.flatMap((k) => [
  rule(`basis.${k}`, [isKind(k), gap("none")], `点＝年ごとの、{from}〜{to}で${KINDS[k].of}（今年は昨日の前まで）`),
  rule(`basis.${k}.dry`, [isKind(k), gap("dry")], `点＝年ごとの、{from}〜{to}で${KINDS[k].of}（今年は昨日の前まで）。雨の日の無い年が{dry}年`),
]);
export const SINCE_RANK_ABOVE: readonly Rule[] = IDS.map((k) => rule(`above.${k}`, [isKind(k), place("below")], `${KINDS[k].more}日があった年は{years}年`));
const MISSING_TEXT = "値の無い日が{missing}日あり、順位はその分下がるかもしれない";
const QUICK_TEXT = "昨日の値は速報値";
export const SINCE_RANK_NOTE: readonly Rule[] = [
  rule("note.missing", [note("missing", "相手の日に値の無い日がある")], MISSING_TEXT),
  rule("note.quick", [note("quick", "昨日の値が速報")], QUICK_TEXT),
  rule("note.both", [note("both", "値の無い日があり、昨日の値が速報")], `${MISSING_TEXT}・${QUICK_TEXT}`),
];

const sayer = (rules: readonly Rule[]) => {
  const byId: ReadonlyMap<string, Rule> = new Map(rules.map((r) => [r.id, r]));
  const ids = rules.map((r) => r.id);
  return (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => sayWeighed(ids, byId, s);
};
const [LEAD_OF, POINT_OF, BASIS_OF, ABOVE_OF, NOTE_OF] = [sayer(SINCE_RANK_LEAD), sayer(SINCE_RANK_POINT), sayer(SINCE_RANK_BASIS), sayer(SINCE_RANK_ABOVE), sayer(SINCE_RANK_NOTE)];
/** 主文の前置き（「昨日の26.7℃は、12/1〜12/15では1978年から」）。 */
export const sinceRankLeadSaid = (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => LEAD_OF(s);
/** 主文の言いたいこと（「いちばん高い」）。 */
export const sinceRankPointSaid = (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => POINT_OF(s);
export const sinceRankBasisSaid = (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => BASIS_OF(s);
export const sinceRankAboveSaid = (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => ABOVE_OF(s);
export const sinceRankNoteSaid = (s: Weighed<OnDay<SinceRankWeighed>>): Said | null => NOTE_OF(s);
