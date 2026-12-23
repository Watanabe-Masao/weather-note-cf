// 割合の言い方（12/20 型×要素の表の「数え・割合・最多」の 2 つ目、12/21 外部レビュー：割合は演算にせず、数えの答えから言葉の層が言う）。
// 材料は agg.count の答え（n・unknownDays・expected・used）だけ。新しい集計はしない（数えと割合が別の日を数えないため）。
// 分母は 2 つあり、混ぜない：
// - 確かめられた日の中の割合 = n ÷ used（判定できた日だけ）
// - 期間全体の割合 = n ÷ expected 〜 (n + unknownDays) ÷ expected（記録の無い日が全部その日だったときまでの幅）
// 「N日に1日」は頻度のように読めるので、言ってよい所を線で限る（SHARE_LINE、12/22 渡辺さんが文の例を見て OK）。
// 記録の無い日があれば「N日に1日」は言わず「少なくとも」。0 日は、そろったときだけ「一度もなかった」。
import { roundJma } from "../numbers";
import { type Said, say } from "../said";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 「N日に1日」と言ってよい線（ここだけで変える）。期間が minDays 日以上、日数が minN 日以上、割合が maxShare 以下。 */
export const SHARE_LINE = { minDays: 30, minN: 3, maxShare: 0.25 } as const;

/** 数えの答え（aggregateOf の agg.count の claim と同じ形）。 */
export interface CountClaim {
  n: number;
  unknownDays: number;
  expected: number;
  used: number;
}

export interface ShareInput {
  /** 数えの意味（例 period.rain10Days）。文の主語は COUNTED から引く。 */
  meaning: string;
  where: string;
  /** 期間（予定の日の初めと終わり）。 */
  from: string;
  to: string;
  count: CountClaim;
  /** 使った日のうち確定前（速報）の日。 */
  provisional: readonly string[];
}

/** 数える日の呼び名（文の主語）。ここに無い数えは、言い方を持たないので言わない。 */
const COUNTED: ReadonlyMap<string, Said> = new Map([["period.rain10Days", say`10mm以上の雨の日`]]);

/** 2 つの分母の割合。確かめられた日が 0 なら among は null。 */
export function shareOf(c: CountClaim): { among: number | null; whole: { lo: number; hi: number } } {
  return { among: c.used ? c.n / c.used : null, whole: { lo: c.n / c.expected, hi: (c.n + c.unknownDays) / c.expected } };
}

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<ShareInput>;
const c = (id: string, says: string, risks: string[], f: (i: ShareInput) => boolean): Cond => ({ id, says, risks, evaluate: (i) => yes(f(i)) });

const SANE = c("count", "数えの答えが整っている（used + unknownDays = expected、0 ≤ n ≤ used）", ["K15"], (i) => i.count.expected >= 1 && i.count.used + i.count.unknownDays === i.count.expected && i.count.n >= 0 && i.count.n <= i.count.used);
const WHOLE = c("whole", "記録の無い日が無い（期間の全部の日を確かめた）", ["K04"], (i) => i.count.unknownDays === 0);
const GAPS = c("gaps", "記録の無い日がある（主文は少なくとも、か確かめられた日に限る）", ["K04"], (i) => i.count.unknownDays > 0 && i.count.used >= 1);
const SOME = c("some", "1 日以上ある", ["K10"], (i) => i.count.n >= 1);
const NONE = c("none", "1 日も無い", ["K10"], (i) => i.count.n === 0);
const LONG = c("long", "期間が SHARE_LINE.minDays 日以上", ["K05"], (i) => i.count.expected >= SHARE_LINE.minDays);
const SHORT = c("short", "期間が SHARE_LINE.minDays 日より短い（「この N 日間では」と期間で限る）", ["K05"], (i) => i.count.expected < SHARE_LINE.minDays);
const rare = (i: ShareInput) => i.count.n >= SHARE_LINE.minN && i.count.n / i.count.expected <= SHARE_LINE.maxShare;
const RARE = c("rare", "日数が SHARE_LINE.minN 日以上で、割合が SHARE_LINE.maxShare 以下（「N日に1日」と言ってよい）", ["K05", "K10"], rare);
const NOT_RARE = c("notRare", "日数が少ないか、割合が大きい（「M日のうちN日」と数のまま言う）", ["K05", "K10"], (i) => !rare(i));
const EXACT = c("exact", "期間の日数が日数で割り切れる（「およそ」を付けない）", ["K10"], (i) => i.count.n >= 1 && i.count.expected % i.count.n === 0);
const ROUGH = c("rough", "割り切れない（いちばん近い整数にして「およそ」を付ける）", ["K10"], (i) => i.count.n >= 1 && i.count.expected % i.count.n !== 0);

const PROV = "（速報値を含む）";
const forms = (t: string) => ({ observed: t, observedProvisional: [t, PROV].join("") });
const formOf = (i: ShareInput): FormKey | null => (!COUNTED.has(i.meaning) ? null : i.provisional.length ? "observedProvisional" : "observed");
const evidence = (i: ShareInput) => [`${i.meaning}@${i.where}:${i.from}..${i.to}`];
const bind = (i: ShareInput) => ({
  name: COUNTED.get(i.meaning)!,
  n: i.count.n,
  days: i.count.expected,
  used: i.count.used,
  unknown: i.count.unknownDays,
  // 「k日に1日」の k：割り切れればちょうど、そうでなければいちばん近い整数（丸めの正本 roundJma）。n が 0 のときは使わない。
  k: i.count.n ? roundJma(i.count.expected / i.count.n, 0) : 0,
});

const rule = (id: string, conditions: Cond[], text: string): WordRule<ShareInput> => ({
  version: 1,
  mainIndicator: "count.share",
  id,
  conditions: [SANE, ...conditions],
  forms: forms(text),
  formOf,
  evidence,
  tests: ["test/words/share.test.ts"],
  fallbackIds: [],
  bind,
});

/** 互いに排他の言い分け（sayOneOf で選ぶ）。どれも、期間の日数と数えた日数を文に残す。 */
export const SHARE_WORDS: readonly WordRule<ShareInput>[] = [
  rule("share.every", [WHOLE, LONG, RARE, EXACT], "{name}は、{k}日に1日（{days}日のうち{n}日）"),
  rule("share.about", [WHOLE, LONG, RARE, ROUGH], "{name}は、およそ{k}日に1日（{days}日のうち{n}日）"),
  rule("share.of", [WHOLE, LONG, SOME, NOT_RARE], "{name}は、{days}日のうち{n}日"),
  rule("share.short", [WHOLE, SHORT, SOME], "{name}は、この{days}日間では{n}日"),
  rule("share.none", [WHOLE, NONE], "{name}は、この{days}日間では一度もありませんでした"),
  // 記録の無い日があるとき：「N日に1日」は言わない。0 日を「少なくとも 0 日」と言わない（無かったと読めるため）。
  rule("share.atLeast", [GAPS, SOME], "{name}は、{days}日のうち少なくとも{n}日（{unknown}日は記録なし）"),
  rule("share.noneSeen", [GAPS, NONE], "{name}は、確かめられた{used}日では一度もありませんでした（{unknown}日は記録なし）"),
];
export const SHARE_BY_ID: ReadonlyMap<string, WordRule<ShareInput>> = new Map(SHARE_WORDS.map((r) => [r.id, r]));
export const SHARE_MAIN: readonly string[] = SHARE_WORDS.map((r) => r.id);
