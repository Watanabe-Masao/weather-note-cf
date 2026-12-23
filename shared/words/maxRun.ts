// 言葉：最高気温の続き（観測の部品＋つなぎ＋予報の部品。12/23 23:12 渡辺さん「観測　3日間連続で最高気温が上がりました＋明日＋も＋予報　上がる見込みです。
// この型にすると は 下がる見込みです。もできそうですね」、22:23「観測と予報を分けた上で数える」）。
// 主張：流れの状態の側（shared/claims/dayFlow.ts flowSayOf）が作った材料だけを読む。向き・日数・2 つの関係（同じ・逆・ほぼ同じ）と根拠の確かさは状態の側が決め、
// ここは数えない・比べない・足さない（「N 日間」の日数も状態の側が返す）。
// 言い切りの強さ（23:29 渡辺さん、根拠を別で管理することで言葉のつなぎ方が見えてくる）：根拠の確かさの名前で言い方を選ぶ。
//   確かめ済み・仮置き＝言う（強さの段は見本を並べて渡辺さんが決める。決まるまでは同じ文）、根拠が無い・分からない＝言わない。
// 「ほぼ同じ」（12/23 23:17 渡辺さん「1℃ 未満は ほぼ同じ と出します」）は状態の関係 flat を受け取って言う。線は読まない。
// 画面にはまだつないでいない（札につなぐ前に外部レビュー）。
import type { FlowSay } from "../claims/dayFlow";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type MaxRunInput = FlowSay;
type Way = "up" | "down";
type Rel = "same" | "opposite" | "flat" | null;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const WORD: Record<Way, { did: string; will: string }> = { up: { did: "上がりました", will: "上がる" }, down: { did: "下がりました", will: "下がる" } };
const flip = (w: Way): Way => (w === "up" ? "down" : "up");

const conds = (dir: Way, rel: Rel): Condition<MaxRunInput>[] => [
  { id: `seen.${dir}`, says: `観測のつなぎで、1℃ 以上の${dir === "up" ? "上がり" : "下がり"}が 2 つ以上続いた（状態の側の数え）`, risks: ["K10"], evaluate: (i) => yes(i.seen?.dir === dir) },
  {
    id: `relation.${rel ?? "none"}`,
    says: rel == null ? "明日の向きが無い・分からない（観測の部品だけ）" : `明日の予報の向きが観測の続きと${rel === "same" ? "同じ" : rel === "opposite" ? "逆" : "比べてほぼ同じ（1℃ 未満の差、線 WORD_BOUNDS.nearSame は状態の側が読む）"}`,
    risks: ["K04", "K11"],
    evaluate: (i) => yes(i.relation === rel),
  },
];
// 根拠の確かさ → 言い方。予報の部品があれば「見込み」（言い方 outlook）、観測だけなら observed。
const formOf = (i: MaxRunInput): FormKey | null => {
  if (i.grounds !== "checked" && i.grounds !== "provisional") return null;
  return i.relation == null ? "observed" : "outlook";
};
const bind = (i: MaxRunInput): Record<string, string | number> => (i.seen ? { n: i.seen.days } : {});
const seenText = (dir: Way, exact: boolean) => `${exact ? "" : "少なくとも"}{n}日間連続で最高気温が${WORD[dir].did}。`;
const aheadText = (dir: Way, rel: Rel) =>
  rel == null ? "" : rel === "same" ? `明日も${WORD[dir].will}見込みです。` : rel === "opposite" ? `明日は${WORD[flip(dir)].will}見込みです。` : "明日はほぼ同じ見込みです。";

const rule = (dir: Way, rel: Rel, exact: boolean): WordRule<MaxRunInput> => {
  const text = seenText(dir, exact) + aheadText(dir, rel);
  return {
    id: `temp.max.run.${dir}.${rel ?? "alone"}${exact ? "" : ".atLeast"}`,
    version: 1,
    mainIndicator: "x1.max",
    conditions: [...conds(dir, rel), { id: `seen.${exact ? "exact" : "atLeast"}`, says: exact ? "続きの始まりが確か（前は逆向きか、1℃ 未満）" : "さかのぼって止まった（7 つ分か、分からない日）：日数は下限", risks: ["K15"], evaluate: (i) => yes(i.seen?.exact === exact) }],
    forms: rel == null ? { observed: text } : { outlook: text },
    formOf,
    bind,
    evidence: (i) => [i.seen?.to, i.ahead?.to, i.groundsRef].filter((x): x is string => x != null).map((x) => `flow:${x}`),
    fallbackIds: [],
    tests: ["test/words/maxRun.test.ts"],
  };
};

const RELS: Rel[] = ["same", "opposite", "flat", null];
export const MAX_RUN: readonly WordRule<MaxRunInput>[] = (["up", "down"] as Way[]).flatMap((d) => RELS.flatMap((r) => [rule(d, r, true), rule(d, r, false)]));
export const MAX_RUN_BY_ID: ReadonlyMap<string, WordRule<MaxRunInput>> = new Map(MAX_RUN.map((r) => [r.id, r]));
export const MAX_RUN_IDS = MAX_RUN.map((r) => r.id);
