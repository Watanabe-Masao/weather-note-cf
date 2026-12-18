// 言葉：今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4、W2-01・04・05・08・09）。画面にはつながない。
// 主張：期間のいちばん低い値との比べ（shared/claims/periodLow.ts periodLowDiffClaim）。差と見せる差はその主張が持ち、ここは引き算しない
// （符号は conds.lowest.shown.d、値の種類は value.kind を読む。暦の日数を数えるのはよい）。
// - 値の種類が対象と期間の保証の組を決める（X1 の言い直しの表）：確定＝対象も期間も確定、下限＝対象が確定で期間に欠けや速報の日、
//   上限＝対象が上限（今日ここまで・締めの前の速報）で期間が確定。言葉ごとに値の種類を 1 つの条件にする（重ねない）。
// - 今日ここまでで並んだ・下回ったは、渡辺さんの確認まで出さない（W2-08。12/18 10:34 の返事に答えが無かった）。登録しない。
// - 予報の最低は言い方を持たない（主張の側でも断る。W2-04）。
import { addDays, daysBetween } from "../dates";
import { seasonLowFrame } from "../claims/periodLow";
import type { Claim } from "../claims/types";
import { formatNumber } from "../numbers";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export interface MinLowInput {
  /** periodLowDiffClaim の答え。 */
  claim: Claim;
}

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const shown = (i: MinLowInput) => i.claim.conds.lowest?.shown ?? null;
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
type Day = "today" | "yesterday";
const OFF: Record<Day, number> = { today: 0, yesterday: -1 };

const common = (d: Day): Condition<MinLowInput>[] => [
  {
    id: "claim.periodLowest",
    says: "主張は日の最低と、期間のいちばん低い値の比べ（相手 periodLowest、1 日の最低）",
    risks: ["K15"],
    evaluate: (i) => {
      const k = i.claim.key;
      return yes(k.side === "diff" && k.partner === "periodLowest" && k.item === "min" && k.grain === "day" && k.span.from === k.span.to);
    },
  },
  { id: "day.base", says: d === "today" ? "対象の日が基準日（今日）" : "対象の日が基準日の前の日（昨日）", risks: ["K06", "K07"], evaluate: (i, c) => yes(i.claim.key.span.from === addDays(c.baseDate, OFF[d])) },
  {
    id: "period.season",
    says: "比べる期間が今冬（対象の日を含む季節の初めの日から、対象の日の前の日まで）",
    risks: ["K06", "K12", "K17"],
    evaluate: (i) => {
      const k = i.claim.key;
      if (k.side !== "diff") return "violated";
      return yes(k.against.from === seasonLowFrame(k.span.from).from && k.against.to === addDays(k.span.from, -1));
    },
  },
];
const kind = (want: "fixed" | "lower" | "upper"): Condition<MinLowInput> => ({
  id: `kind.${want}`,
  says:
    want === "fixed" ? "差が確定（対象の日も期間も確定）" : want === "lower" ? "差が下限（対象の日は確定、期間に欠けか速報の日がある）" : "差が上限（対象の日は今日ここまで、期間は確定）",
  risks: ["K04", "K05"],
  evaluate: (i) => yes(i.claim.value.kind === want),
});
const sign = (want: ">" | "=" | "<"): Condition<MinLowInput> => ({
  id: `shown${want}0`,
  says: `見せる差（対象の日 − 期間のいちばん低い値、両側を見せる桁に丸めてから引いた差）が ${want} 0`,
  risks: ["K10"],
  evaluate: (i) => {
    const s = shown(i);
    if (s == null) return "unknown";
    return yes(want === ">" ? s.d > 0 : want === "<" ? s.d < 0 : s.d === 0);
  },
});

// 言い方の鍵：予報 → 言い方なし（断る）、今日ここまでの観測 → soFar、ほか（1 日の観測）→ observed。
const formOf = (i: MinLowInput): FormKey | null => (i.claim.guarantee === "forecast" ? "forecast" : i.claim.guarantee !== "observed" ? null : i.claim.marks.soFar ? "soFar" : "observed");
const bind = (i: MinLowInput): Record<string, string | number> => {
  const s = shown(i);
  const k = i.claim.key;
  const days = k.side === "diff" ? daysBetween(k.against.from, k.against.to).length : 0;
  return { x: s == null ? "" : formatNumber(Math.abs(s.d), s.digits), from: k.side === "diff" ? md(k.against.from) : "", days };
};
const rule = (id: string, d: Day, conds: Condition<MinLowInput>[], text: string): WordRule<MinLowInput> => ({
  id,
  version: 1,
  mainIndicator: "day.min",
  conditions: [...common(d), ...conds],
  forms: { [d === "today" ? "soFar" : "observed"]: text },
  formOf,
  bind,
  evidence: (i) => [`periodLowest:${i.claim.key.place}:${i.claim.key.span.from}`],
  fallbackIds: [],
  tests: ["test/words/minLow.test.ts"],
});

export const MIN_LOW: readonly WordRule<MinLowInput>[] = [
  rule("temp.min.today.toRecord", "today", [kind("upper"), sign(">")], "今日ここまでの最低気温は、今冬（{from} から {days} 日間）のいちばん低い最低気温まで、あと {x}℃"),
  rule("temp.min.yesterday.toRecord", "yesterday", [kind("fixed"), sign(">")], "昨日の最低気温は、今冬のいちばん低い最低気温まであと {x}℃ でした"),
  rule("temp.min.yesterday.tie", "yesterday", [kind("fixed"), sign("=")], "昨日の最低気温は、今冬のいちばん低い最低気温に並びました"),
  rule("temp.min.yesterday.record", "yesterday", [kind("fixed"), sign("<")], "昨日の最低気温は、今冬でいちばん低くなりました"),
  rule("temp.min.yesterday.toRecord.atLeast", "yesterday", [kind("lower"), sign(">")], "昨日の最低気温は、今冬のいちばん低い最低気温まで少なくとも {x}℃ ありました"),
  // 期間に欠けがあるので「更新」とは言わない（WT-17）。差 0 は出さない（仕様 10.4）。
  rule("temp.min.yesterday.lowestOfChecked", "yesterday", [kind("lower"), sign("<")], "昨日の最低気温は、今冬の確かめられた日の中でいちばん低い値でした"),
];
export const MIN_LOW_BY_ID: ReadonlyMap<string, WordRule<MinLowInput>> = new Map(MIN_LOW.map((r) => [r.id, r]));
