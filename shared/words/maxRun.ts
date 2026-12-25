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
// 今日のページの最高気温の札が、続きを言える日だけ使う（12/24 渡辺さん「見本の形でつなぐ」、worker/src/cards/maxFlow.ts）。札は観測の部品と予報の部品を
//   2 行に分けるので、同じ条件の台帳から、部品だけの文（MAX_RUN_SEEN・MAX_RUN_AHEAD）も作る。根拠の行の文は下の MAX_RUN_COUNTED から。
import type { FlowSay } from "../claims/dayFlow";
import type { MaxRunBasis } from "../claims/maxRunCard";
import type { Said, Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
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
  if (rel === "flat") return `${day}の予報は${prev}と同じくらいです`;
  return rel === "same" ? `${day}も${WORD[dir].will}見込みです` : `${day}は${WORD[flip(dir)].will}見込みです`;
};

/** 札の 1 行目（観測の部品）・2 行目（予報の部品）・1 つにつないだ文。条件はどれも同じ。 */
type Piece = "whole" | "seen" | "ahead";
const rule = (dir: Way, rel: Rel, exact: boolean, through: Through, piece: Piece = "whole"): WordRule<MaxRunInput> => {
  const head = seenText(dir, exact, through);
  const tail = aheadText(dir, rel, through);
  const text = piece === "seen" ? head : piece === "ahead" ? tail : tail === "" ? `${head}。` : `${head}。${tail}。`;
  return {
    id: `temp.max.run.${dir}.${through}.${rel ?? "alone"}${exact ? "" : ".atLeast"}${piece === "whole" ? "" : `.${piece}`}`,
    version: 3,
    mainIndicator: "x1.max",
    conditions: conds(dir, rel, through, exact),
    forms: { observed: text, observedProvisional: text },
    formOf,
    bind,
    evidence: (i) => [i.seen?.to, i.ahead?.status === "ok" ? i.ahead.to : null].filter((x): x is string => x != null).map((x) => `flow:${x}`).concat([`grounds:${i.groundsIds.seen}`, `grounds:${i.groundsIds.ahead}`], i.seen?.provisional ? ["quality:provisional"] : []),
    fallbackIds: [],
    tests: ["test/words/maxRun.test.ts", "test/words/maxRun-scenarios.test.ts"],
  };
};

const RELS: Rel[] = ["same", "opposite", "flat", null];
const all = (rels: readonly Rel[], piece?: Piece) =>
  (["up", "down"] as Way[]).flatMap((d) => (["today", "yesterday"] as Through[]).flatMap((t) => rels.flatMap((r) => [rule(d, r, true, t, piece), rule(d, r, false, t, piece)])));
export const MAX_RUN: readonly WordRule<MaxRunInput>[] = all(RELS);
export const MAX_RUN_BY_ID: ReadonlyMap<string, WordRule<MaxRunInput>> = new Map(MAX_RUN.map((r) => [r.id, r]));
export const MAX_RUN_IDS = MAX_RUN.map((r) => r.id);

const byId = <I>(rules: readonly WordRule<I>[]): ReadonlyMap<string, WordRule<I>> => new Map(rules.map((r) => [r.id, r]));
export const MAX_RUN_SEEN = all(RELS, "seen");
export const MAX_RUN_AHEAD = all(["same", "opposite", "flat"], "ahead");
const [SEEN_BY_ID, AHEAD_BY_ID] = [byId(MAX_RUN_SEEN), byId(MAX_RUN_AHEAD)];

/** Worker の札の文：観測の部品（1 行目）。 */
export const maxRunSeenSaid = (s: Stated<OnDay<MaxRunInput>>): Said | null => sayState(MAX_RUN_SEEN.map((r) => r.id), SEEN_BY_ID, s);
/** Worker の札の文：予報の部品（2 行目。言わない日は null）。 */
export const maxRunAheadSaid = (s: Stated<OnDay<MaxRunInput>>): Said | null => sayState(MAX_RUN_AHEAD.map((r) => r.id), AHEAD_BY_ID, s);

// ---- 根拠の行 ----（どの日を数えたか・明日の向きを何と比べたか・予報を言わないわけ。材料は shared/claims/maxRunCard.ts が決める）
type BasisRule = WordRule<MaxRunBasis>;
const basisRule = (id: string, form: FormKey, text: string, condition: Condition<MaxRunBasis>, dated = false): BasisRule => ({
  id: `temp.max.run.${id}`,
  version: 1,
  mainIndicator: "x1.max",
  conditions: [condition],
  forms: { [form]: text },
  formOf: () => form,
  bind: (i): Record<string, Slot> => (dated ? { m: +i.from.slice(5, 7), d: +i.from.slice(8, 10) } : {}),
  evidence: (i) => [`flow:${i.from}`],
  fallbackIds: [],
  tests: ["test/words/maxRun-card.test.ts"],
});
const QUICK: Record<MaxRunBasis["quick"], string> = { none: "", today: "（今日は速報値）", some: "（速報値を含む）" };
export const MAX_RUN_COUNTED: readonly BasisRule[] = (["today", "yesterday"] as Through[]).flatMap((t: Through) =>
  (["none", "today", "some"] as const).map((q: MaxRunBasis["quick"]) =>
    basisRule(`counted.${t}.${q}`, q === "none" ? "observed" : "observedProvisional", `数えたのは{m}/{d}〜${t === "today" ? "今日" : "昨日"}の観測${QUICK[q]}`, { id: `counted.${t}.${q}`, says: `${t === "today" ? "今日" : "昨日"}まで数え、速報の値は${q === "none" ? "無い" : q === "today" ? "今日だけ" : "今日のほかにもある"}`, risks: ["K06"], evaluate: (i) => yes(i.through === t && i.quick === q) }, true),
  ),
);
export const MAX_RUN_WHY: readonly BasisRule[] = [
  basisRule("against.observed", "outlook", "明日は、今日の観測と比べた向き", { id: "against.observed", says: "明日の予報を、出そろった今日の観測と比べた", risks: ["K04"], evaluate: (i) => yes(i.against === "observed") }),
  basisRule("against.forecast", "forecast", "明日は、今日の予報と比べた向き", { id: "against.forecast", says: "明日の予報を、今日の予報と比べた", risks: ["K04"], evaluate: (i) => yes(i.against === "forecast") }),
  ...(["today", "tomorrow"] as const).map((d: NonNullable<MaxRunBasis["late"]>) => basisRule(`late.${d}`, "forecast", `${d === "today" ? "今日" : "明日"}の予報は、新しい発表がまだ届いていません`, { id: `late.${d}`, says: "予報を言わないわけが、定時の発表がまだ届いていないこと", risks: ["K11"], evaluate: (i) => yes(i.late === d) })),
  basisRule("waits", "forecast", "明日は、18時の観測がそろってから比べます", { id: "waits", says: "予報を言わないわけが、18 時の観測がまだそろっていないこと", risks: ["K11"], evaluate: (i) => yes(i.waits) }),
];
const [COUNTED_BY_ID, WHY_BY_ID] = [byId(MAX_RUN_COUNTED), byId(MAX_RUN_WHY)];
/** Worker の札の根拠の行：数えた日。 */
export const maxRunCountedSaid = (s: Stated<OnDay<MaxRunBasis>>): Said | null => sayState(MAX_RUN_COUNTED.map((r) => r.id), COUNTED_BY_ID, s);
/** Worker の札の根拠の行：明日を何と比べたか、または予報を言わないわけ（どちらも無ければ null）。 */
export const maxRunWhySaid = (s: Stated<OnDay<MaxRunBasis>>): Said | null => sayState(MAX_RUN_WHY.map((r) => r.id), WHY_BY_ID, s);
