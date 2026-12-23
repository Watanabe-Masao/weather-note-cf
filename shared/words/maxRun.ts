// 言葉：最高気温の続き（観測の部品＋つなぎ＋予報の部品。12/23 23:12 渡辺さん「観測　3日間連続で最高気温が上がりました＋明日＋も＋予報　上がる見込みです。
// この型にすると は 下がる見込みです。もできそうですね」、22:23「観測と予報を分けた上で数える」）。
// 主張：流れの状態の側（shared/claims/dayFlow.ts flowSayOf）が作った材料だけを読む。向き・日数・どこまで数えたか・予報の日・2 つの関係
// （同じ・逆・ほぼ同じ）と根拠の確かさは状態の側が決め、ここは数えない・比べない・足さない・日付を見ない。
// 決めたこと（12/24 0:09 外部レビュー 1 のあとの札、渡辺さん）：
//   朝など今日がまだ確かめられないときは「昨日まで」で切り、予報の部品は今日の日で言う（「昨日まで4日間連続で…。今日も上がる見込みです。」）。
//   予報の差が 1℃ 未満のときは予報を主語にする（「明日の予報は今日と同じくらいです。」、予報の差 0 でも実際に 1℃ 未満は 56%＝PR 1241）。
//   言い切りの強さは、線の確かさと値の質の 2 つで決める：観測で起きたことは線が仮置きでも言い切る（確かさが無い・分からないなら言わない）。
//   弱めるのは予報の部品（「見込み」、予報が確定前の印を持てば言わない）だけ。
// 速報値を含む続き（12/24 渡辺さんの札「根拠の行に出す」）：文には添えない（ほぼ毎日出るため）。形 observedProvisional と根拠の印
//   quality:provisional で答えに残し、根拠の行が「速報値を含む」と出す（根拠の行はまだ無い。画面につなぐときに作る）。
// 画面にはまだつないでいない（外部レビュー 1 の再レビューのあと）。
import type { FlowSay } from "../claims/dayFlow";
import type { Slot } from "../said";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type MaxRunInput = FlowSay;
type Way = "up" | "down";
type Rel = "same" | "opposite" | "flat" | null;
type Through = "today" | "yesterday";

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const said = (g: FlowSay["grounds"]["seen"]) => g === "checked" || g === "provisional";
/** 予報の部品を言えるか（状態の関係があり、予報の確かさがあり、予報が確定前でない）。 */
const aheadSayable = (i: MaxRunInput) => i.relation != null && said(i.grounds.ahead) && i.ahead?.status === "ok" && !i.ahead.provisional;
const WORD: Record<Way, { did: string; will: string }> = { up: { did: "上がりました", will: "上がる" }, down: { did: "下がりました", will: "下がる" } };
const flip = (w: Way): Way => (w === "up" ? "down" : "up");

const conds = (dir: Way, rel: Rel, through: Through, exact: boolean): Condition<MaxRunInput>[] => [
  { id: "status.ok", says: "並びが入口の確かめを通った（基準日・日付・知り方）", risks: ["K06", "K07"], evaluate: (i) => yes(i.status === "ok") },
  { id: "item.max", says: "最高気温の並び（最低の並びで「最高気温が」と言わない）", risks: ["K04"], evaluate: (i) => yes(i.item === "max") },
  { id: `seen.${dir}`, says: `観測のつなぎで、1℃ 以上の${dir === "up" ? "上がり" : "下がり"}が 2 つ以上続いた（状態の側の数え）`, risks: ["K10"], evaluate: (i) => yes(i.seen?.dir === dir) },
  { id: `seen.through.${through}`, says: through === "today" ? "今日ここまでの観測まで数えた" : "昨日まで数えた（今日はまだ確かめられない）", risks: ["K04", "K06"], evaluate: (i) => yes(i.seen?.through === through) },
  {
    id: `relation.${rel ?? "none"}`,
    says:
      rel == null
        ? "予報の部品を言わない（予報が無い・読めない・確かさが無い・確定前）"
        : `予報の向きが観測の続きと${rel === "same" ? "同じ" : rel === "opposite" ? "逆" : "比べてほぼ同じ（1℃ 未満の差、線は状態の側が読む）"}で、予報の部品を言える`,
    risks: ["K04", "K11"],
    evaluate: (i) => yes(rel == null ? !aheadSayable(i) : aheadSayable(i) && i.relation === rel),
  },
  { id: `seen.${exact ? "exact" : "atLeast"}`, says: exact ? "続きの始まりが確か（前は逆向きか、1℃ 未満）" : "さかのぼって止まった（7 つ分か、分からない日）：日数は下限", risks: ["K15"], evaluate: (i) => yes(i.seen?.exact === exact) },
];
// 観測の確かさが無い・分からないなら言わない。速報値を含む続きは observedProvisional（文は同じ、根拠の行に印）。
const formOf = (i: MaxRunInput): FormKey | null => {
  if (!said(i.grounds.seen) || !i.seen) return null;
  return i.seen.provisional ? "observedProvisional" : "observed";
};
const bind = (i: MaxRunInput): Record<string, Slot> => (i.seen ? { n: i.seen.days } : {});
const seenText = (dir: Way, exact: boolean, through: Through) => `${through === "yesterday" ? "昨日まで" : ""}${exact ? "" : "少なくとも"}{n}日間連続で最高気温が${WORD[dir].did}`;
const aheadText = (dir: Way, rel: Rel, through: Through) => {
  const day = through === "today" ? "明日" : "今日";
  const prev = through === "today" ? "今日" : "昨日";
  if (rel == null) return "";
  if (rel === "flat") return `${day}の予報は${prev}と同じくらいです。`;
  return rel === "same" ? `${day}も${WORD[dir].will}見込みです。` : `${day}は${WORD[flip(dir)].will}見込みです。`;
};

const rule = (dir: Way, rel: Rel, exact: boolean, through: Through): WordRule<MaxRunInput> => {
  const head = seenText(dir, exact, through);
  const tail = aheadText(dir, rel, through);
  return {
    id: `temp.max.run.${dir}.${through}.${rel ?? "alone"}${exact ? "" : ".atLeast"}`,
    version: 3,
    mainIndicator: "x1.max",
    conditions: conds(dir, rel, through, exact),
    forms: { observed: `${head}。${tail}`, observedProvisional: `${head}。${tail}` },
    formOf,
    bind,
    evidence: (i) => [i.seen?.to, i.ahead?.status === "ok" ? i.ahead.to : null].filter((x): x is string => x != null).map((x) => `flow:${x}`).concat([`grounds:${i.groundsIds.seen}`, `grounds:${i.groundsIds.ahead}`], i.seen?.provisional ? ["quality:provisional"] : []),
    fallbackIds: [],
    tests: ["test/words/maxRun.test.ts", "test/words/maxRun-scenarios.test.ts"],
  };
};

const RELS: Rel[] = ["same", "opposite", "flat", null];
export const MAX_RUN: readonly WordRule<MaxRunInput>[] = (["up", "down"] as Way[]).flatMap((d) =>
  (["today", "yesterday"] as Through[]).flatMap((t) => RELS.flatMap((r) => [rule(d, r, true, t), rule(d, r, false, t)])),
);
export const MAX_RUN_BY_ID: ReadonlyMap<string, WordRule<MaxRunInput>> = new Map(MAX_RUN.map((r) => [r.id, r]));
export const MAX_RUN_IDS = MAX_RUN.map((r) => r.id);
