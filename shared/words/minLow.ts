// 言葉：今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4、W2-01・04・05・08・09）。画面にはつながない。
// 主張：期間のいちばん低い値との比べ（shared/claims/periodLow.ts periodLowDiffClaim）。差と見せる差はその主張が持ち、ここは引き算しない
// （見せる差の向きと大きさ・期間が今冬かは、状態の側 shared/claims/minLow.ts が決めた名前を読む。値の種類は value.kind）。
// - 値の種類が対象と期間の保証の組を決める（X1 の言い直しの表）：確定＝対象も期間も確定、下限＝対象が確定で期間に欠けや速報の日、
//   上限＝対象が上限（今日ここまで・締めの前の速報）で期間が確定。言葉ごとに値の種類を 1 つの条件にする（重ねない）。
// - 今日ここまでで並んだ・下回った（12/18 18:34 渡辺さん、外部審査 R5 の勧め）：下回ったは今日のうちに消えない事実（上限 < 期間の確定値）。
//   並んだは今の観測値が今冬の最低に等しいという今の状態（このあと下がれば「下回った」に移る）。どちらも確かめた日との関係（checked）で決める。
// - 「今冬」は冬の言葉なので、対象の日が冬（seasonOf）であることを条件にする（R5-06）。
// - 予報の最低は言い方を持たない（主張の側でも断る。W2-04）。
import { addDays } from "../dates";
import type { MinLowInput, MinLowNow } from "../claims/minLow";
import { seasonOf } from "../seasonCalendar";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type { MinLowInput };

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const md = (d: string) => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
type Day = "today" | "yesterday";

const common = (d: Day): Condition<MinLowInput>[] => [
  {
    id: "claim.periodLowest",
    says: "主張は日の最低と、期間のいちばん低い値の比べ（相手 periodLowest、1 日の最低）",
    risks: ["K15"],
    evaluate: (i) => {
      const k = i.claim.key;
      return yes(k.side === "diff" && k.partner === "periodLowest" && k.item === "min" && k.grain === "day" && i.now.day !== null);
    },
  },
  { id: "day.base", says: d === "today" ? "対象の日が基準日（今日）" : "対象の日が基準日の前の日（昨日）", risks: ["K06", "K07"], evaluate: (i, c) => (d === "today" ? yes(i.claim.key.span.from === c.baseDate) : yes(i.claim.key.span.from === addDays(c.baseDate, -1))) },
  {
    id: "period.season",
    says: "比べる期間が今冬（対象の日を含む季節の初めの日から、対象の日の前の日まで）",
    risks: ["K06", "K12", "K17"],
    evaluate: (i) => yes(i.now.since?.season === true),
  },
  { id: "season.winter", says: "対象の日が冬（12〜2 月。文が「今冬」と言う）", risks: ["K06", "K08"], evaluate: (i) => yes(seasonOf(i.claim.key.span.from).name === "冬") },
];
const kind = (want: "fixed" | "lower" | "upper"): Condition<MinLowInput> => ({
  id: `kind.${want}`,
  says:
    want === "fixed" ? "差が確定（対象の日も期間も確定）" : want === "lower" ? "差が下限（対象の日は確定、期間に欠けか速報の日がある）" : "差が上限（対象の日は今日ここまで、期間は確定）",
  risks: ["K04", "K05"],
  // 差が不明（資料が足りない・断った）は気象の関係が反証されたのではないので unknown。値の種類が別（入力の形が言葉と合わない）は violated（R5-09）。
  evaluate: (i) => (i.claim.value.kind === "unknown" ? "unknown" : yes(i.claim.value.kind === want)),
});
type Way = NonNullable<MinLowNow["gap"]>["way"];
const MARK: Readonly<Record<Way, string>> = { above: ">", same: "=", below: "<" };
const sign = (want: Way): Condition<MinLowInput> => ({
  id: `shown${MARK[want]}0`,
  says: `見せる差（対象の日 − 期間のいちばん低い値、両側を見せる桁に丸めてから引いた差）が ${MARK[want]} 0`,
  risks: ["K10"],
  evaluate: (i) => (i.now.gap === null ? "unknown" : yes(i.now.gap.way === want)),
});

const checked = (want: "higher" | "equal" | "lower"): Condition<MinLowInput> => ({
  id: `checked.${want}`,
  says: `対象の日の値が、期間の確かめた日のいちばん低い値より${want === "higher" ? "高い" : want === "lower" ? "低い" : "と等しい"}（速報の日が候補にあれば分からない）`,
  risks: ["K04", "K05", "K12"],
  evaluate: (i) => {
    const c = i.claim.conds.lowest?.checked;
    return c == null || c === "unknown" ? "unknown" : yes(c === want);
  },
});

// 言い方の鍵：予報 → 言い方なし（断る）、今日ここまでの観測 → soFar、ほか（1 日の観測）→ observed。
const formOf = (i: MinLowInput): FormKey | null => (i.claim.guarantee === "forecast" ? "forecast" : i.claim.guarantee !== "observed" ? null : i.claim.marks.soFar ? "soFar" : "observed");
const bind = ({ now: { gap, since } }: MinLowInput): Record<string, Slot> => ({ x: gap ? sayNumber(gap.by, gap.digits) : say``, from: since ? md(since.from) : say``, days: since ? since.days : say`` });
const rule = (id: string, d: Day, conds: Condition<MinLowInput>[], text: string): WordRule<MinLowInput> => ({
  id,
  version: 1,
  mainIndicator: "day.min",
  conditions: [...common(d), ...conds],
  forms: { [d === "today" ? "soFar" : "observed"]: text },
  formOf,
  bind,
  // 使った主張の鍵（地点・対象の日・期間・両側の定義と版を含む。R5-08）と、主張の状態の版（R7-03）。
  evidence: (i) => [i.keyText, i.now.version],
  fallbackIds: [],
  tests: ["test/words/minLow.test.ts"],
});

export const MIN_LOW: readonly WordRule<MinLowInput>[] = [
  rule("temp.min.today.toRecord", "today", [kind("upper"), sign("above")], "今日ここまでの最低気温は、今冬（{from} から {days} 日間）のいちばん低い最低気温まで、あと {x}℃"),
  rule("temp.min.today.tie", "today", [kind("upper"), checked("equal")], "今日ここまでで、今冬のいちばん低い最低気温に並びました"),
  rule("temp.min.today.record", "today", [kind("upper"), checked("lower")], "今日ここまでで、今冬のいちばん低い最低気温を下回りました"),
  rule("temp.min.yesterday.toRecord", "yesterday", [kind("fixed"), sign("above")], "昨日の最低気温は、今冬のいちばん低い最低気温まであと {x}℃ でした"),
  rule("temp.min.yesterday.tie", "yesterday", [kind("fixed"), sign("same")], "昨日の最低気温は、今冬のいちばん低い最低気温に並びました"),
  rule("temp.min.yesterday.record", "yesterday", [kind("fixed"), sign("below")], "昨日の最低気温は、今冬でいちばん低くなりました"),
  rule("temp.min.yesterday.toRecord.atLeast", "yesterday", [kind("lower"), sign("above")], "昨日の最低気温は、今冬のいちばん低い最低気温まで少なくとも {x}℃ ありました"),
  // 期間に欠けがあるので「更新」とは言わない（WT-17）。確かめた日との関係で決め、速報の日が候補にあれば言わない（R5-05）。差 0 は出さない（仕様 10.4）。
  rule("temp.min.yesterday.lowestOfChecked", "yesterday", [kind("lower"), checked("lower")], "昨日の最低気温は、今冬の確かめられた日の中でいちばん低い値でした"),
];
export const MIN_LOW_BY_ID: ReadonlyMap<string, WordRule<MinLowInput>> = new Map(MIN_LOW.map((r) => [r.id, r]));
const MIN_LOW_IDS = MIN_LOW.map((r) => r.id);

/** Worker の札の文：今冬のいちばん低い最低気温との比べ。 */
export const minLowSaid = (s: Stated<OnDay<MinLowInput>>): Said | null => sayState(MIN_LOW_IDS, MIN_LOW_BY_ID, s);

/** 今冬の線の図の字：横線までの残り（確かな数のときだけ）と、いちばん低い値。 */
export interface MinLowFigureSaid {
  gap: Said | null;
  record: Said | null;
}
export const minLowFigureSaid = ({ now: { gap, measured, record } }: MinLowInput): MinLowFigureSaid => ({
  gap: gap && measured ? sayNumber(gap.by, gap.digits, "℃") : null,
  record: record && say`今冬いちばん ${sayNumber(record.v, 1, "℃")}（${md(record.date)}）`,
});
