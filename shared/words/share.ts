// 割合の言い方（12/20 型×要素の表の「数え・割合・最多」の 2 つ目）。数・線・割り切れるかは shared/claims/share.ts が決め、ここは名前だけを読む。
// 記録の無い日があれば「N日に1日」は言わず「少なくとも」。0 日は、そろったときだけ「一度もなかった」。
import type { ShareNow, ShareState } from "../claims/share";
import { type Said, say } from "../said";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 数える日の呼び名（文の主語）。ここに無い数えは、言い方を持たないので言わない。 */
const COUNTED: ReadonlyMap<string, Said> = new Map([["period.rain10Days", say`10mm以上の雨の日`]]);

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<ShareState>;
const c = (id: string, says: string, risks: string[], f: (now: ShareNow) => boolean): Cond => ({ id, says, risks, evaluate: (i) => yes(f(i.now)) });

const SANE = c("count", "数えの答えが整っている（used + unknownDays = expected、0 ≤ n ≤ used）", ["K15"], (x) => x.sane);
const WHOLE = c("whole", "記録の無い日が無い（期間の全部の日を確かめた）", ["K04"], (x) => x.gaps === "none");
const GAPS = c("gaps", "記録の無い日がある（主文は少なくとも、か確かめられた日に限る）", ["K04"], (x) => x.gaps === "some");
const SOME = c("some", "1 日以上ある", ["K10"], (x) => x.hits === "some");
const NONE = c("none", "1 日も無い", ["K10"], (x) => x.hits === "none");
const LONG = c("long", "期間が SHARE_LINE.minDays 日以上", ["K05"], (x) => x.span === "long");
const SHORT = c("short", "期間が SHARE_LINE.minDays 日より短い（「この N 日間では」と期間で限る）", ["K05"], (x) => x.span === "short");
const RARE = c("rare", "日数が SHARE_LINE.minN 日以上で、割合が SHARE_LINE.maxShare 以下（「N日に1日」と言ってよい）", ["K05", "K10"], (x) => x.rate === "rare");
const NOT_RARE = c("notRare", "日数が少ないか、割合が大きい（「M日のうちN日」と数のまま言う）", ["K05", "K10"], (x) => x.rate === "often");
const EXACT = c("exact", "期間の日数が日数で割り切れる（「およそ」を付けない）", ["K10"], (x) => x.every?.even === true);
const ROUGH = c("rough", "割り切れない（いちばん近い整数にして「およそ」を付ける）", ["K10"], (x) => x.every?.even === false);

const PROV = "（速報値を含む）";
const forms = (t: string) => ({ observed: t, observedProvisional: [t, PROV].join("") });
const formOf = (i: ShareState): FormKey | null => (!COUNTED.has(i.meaning) ? null : i.provisional.length ? "observedProvisional" : "observed");
const evidence = (i: ShareState) => [`${i.meaning}@${i.where}:${i.from}..${i.to}`];
const bind = (i: ShareState) => ({
  name: COUNTED.get(i.meaning)!,
  n: i.count.n,
  days: i.count.expected,
  used: i.count.used,
  unknown: i.count.unknownDays,
  ...(i.now.every && { k: i.now.every.k }),
});

const rule = (id: string, conditions: Cond[], text: string): WordRule<ShareState> => ({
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
export const SHARE_WORDS: readonly WordRule<ShareState>[] = [
  rule("share.every", [WHOLE, LONG, RARE, EXACT], "{name}は、{k}日に1日（{days}日のうち{n}日）"),
  rule("share.about", [WHOLE, LONG, RARE, ROUGH], "{name}は、およそ{k}日に1日（{days}日のうち{n}日）"),
  rule("share.of", [WHOLE, LONG, SOME, NOT_RARE], "{name}は、{days}日のうち{n}日"),
  rule("share.short", [WHOLE, SHORT, SOME], "{name}は、この{days}日間では{n}日"),
  rule("share.none", [WHOLE, NONE], "{name}は、この{days}日間では一度もありませんでした"),
  // 記録の無い日があるとき：「N日に1日」は言わない。0 日を「少なくとも 0 日」と言わない（無かったと読めるため）。
  rule("share.atLeast", [GAPS, SOME], "{name}は、{days}日のうち少なくとも{n}日（{unknown}日は記録なし）"),
  rule("share.noneSeen", [GAPS, NONE], "{name}は、確かめられた{used}日では一度もありませんでした（{unknown}日は記録なし）"),
];
export const SHARE_BY_ID: ReadonlyMap<string, WordRule<ShareState>> = new Map(SHARE_WORDS.map((r) => [r.id, r]));
export const SHARE_MAIN: readonly string[] = SHARE_WORDS.map((r) => r.id);
