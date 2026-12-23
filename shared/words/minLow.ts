// 言葉：今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4、W2-01・04・05・08・09）。画面にはつながない。
// 主張：期間のいちばん低い値との比べ（shared/claims/periodLow.ts periodLowDiffClaim）。差と見せる差はその主張が持ち、ここは引き算しない
// （符号は conds.lowest.shown.d、値の種類は value.kind を読む。暦の日数を数えるのはよい）。
// - 値の種類が対象と期間の保証の組を決める（X1 の言い直しの表）：確定＝対象も期間も確定、下限＝対象が確定で期間に欠けや速報の日、
//   上限＝対象が上限（今日ここまで・締めの前の速報）で期間が確定。言葉ごとに値の種類を 1 つの条件にする（重ねない）。
// - 今日ここまでで並んだ・下回った（12/18 18:34 渡辺さん、外部審査 R5 の勧め）：下回ったは今日のうちに消えない事実（上限 < 期間の確定値）。
//   並んだは今の観測値が今冬の最低に等しいという今の状態（このあと下がれば「下回った」に移る）。どちらも確かめた日との関係（checked）で決める。
// - 「今冬」は冬の言葉なので、対象の日が冬（seasonOf）であることを条件にする（R5-06）。
// - 予報の最低は言い方を持たない（主張の側でも断る。W2-04）。
import { addDays, daysBetween } from "../dates";
import type { KeyedClaim } from "../claims/keyText";
import { seasonOf, seasonSoFarFrame } from "../seasonCalendar";
import type { Claim } from "../claims/types";
import { type Said, say, sayNumber, type Slot } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** periodLowDiffClaim の答えと、その鍵の文字（keyed が組にする）。 */
export type MinLowInput = KeyedClaim;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const shown = (i: MinLowInput) => i.claim.conds.lowest?.shown ?? null;
const md = (d: string) => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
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
      return yes(k.against.from === seasonSoFarFrame(k.span.from).from && k.against.to === addDays(k.span.from, -1));
    },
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
const bind = (i: MinLowInput): Record<string, Slot> => {
  const s = shown(i);
  const k = i.claim.key;
  const days = k.side === "diff" ? daysBetween(k.against.from, k.against.to).length : 0;
  return { x: s == null ? say`` : sayNumber(Math.abs(s.d), s.digits), from: k.side === "diff" ? md(k.against.from) : say``, days };
};
const rule = (id: string, d: Day, conds: Condition<MinLowInput>[], text: string): WordRule<MinLowInput> => ({
  id,
  version: 1,
  mainIndicator: "day.min",
  conditions: [...common(d), ...conds],
  forms: { [d === "today" ? "soFar" : "observed"]: text },
  formOf,
  bind,
  // 使った主張の鍵（地点・対象の日・期間・両側の定義と版を含む。R5-08）と、主張の状態の版（R7-03）。
  evidence: (i) => [i.keyText, lowStateText(i.claim)],
  fallbackIds: [],
  tests: ["test/words/minLow.test.ts"],
});

/**
 * 主張の状態の版（R7-03）：言葉を選んだときの主張の中身を、決まった欄と順の JSON にした物。
 * 同じ鍵でも、両側の値・種類、いちばん低い日と同じ値の日数、採否（予定・使った・不明・速報・使わなかった日）、
 * 期間の取得の時点、今日ここまでの時刻、速報の印、比べの答えのどれかが違えば別の文字列になる（R5-T21・R6-T10・R7-T09〜T14）。
 * 同じ主張を作り直せば同じ文字列（欄の順は下の並びで固定。excluded はここで日付・わけの順に並べ直す：R8-07）。
 * 入れていない物（R8-05・R8-06。主張は過去の時刻の再現を保証しない、仕様 第 3 版 末尾の R7-06）：
 *   どの日が速報か（limited は日数だけ）、対象の日と期間の日の取得の時刻と provider（期間は asOf だけ）、
 *   今日ここまでのいちばん低い値を観測した時刻（言葉で使わない）。excluded の why は自由な文なので、言い回しが変われば state も変わる。
 */
export function lowStateText(c: Claim): string {
  const l = c.conds.lowest;
  const m = c.marks;
  const state = {
    v: 1,
    target: { v: c.conds.pairA ?? null, kind: l?.kinds?.target ?? null },
    low: l ? { v: l.v, kind: l.kinds?.low ?? null, t: l.t, same: l.same } : null,
    diff: { kind: c.value.kind, v: c.value.v },
    adoption: l ? { expected: l.expected, used: l.used, unknownDays: l.unknownDays, limited: l.limited, excluded: (l.excluded ?? []).map((e) => [e.date, e.why]).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : a[0] + a[1] > b[0] + b[1] ? 1 : 0)) } : null,
    asOf: l?.asOf ?? null,
    soFarUntil: m.soFar ? (m.soFarUntil ?? null) : null,
    provisional: m.provisional === true,
    checked: l?.checked ?? null,
  };
  return `state:${JSON.stringify(state)}`;
}

export const MIN_LOW: readonly WordRule<MinLowInput>[] = [
  rule("temp.min.today.toRecord", "today", [kind("upper"), sign(">")], "今日ここまでの最低気温は、今冬（{from} から {days} 日間）のいちばん低い最低気温まで、あと {x}℃"),
  rule("temp.min.today.tie", "today", [kind("upper"), checked("equal")], "今日ここまでで、今冬のいちばん低い最低気温に並びました"),
  rule("temp.min.today.record", "today", [kind("upper"), checked("lower")], "今日ここまでで、今冬のいちばん低い最低気温を下回りました"),
  rule("temp.min.yesterday.toRecord", "yesterday", [kind("fixed"), sign(">")], "昨日の最低気温は、今冬のいちばん低い最低気温まであと {x}℃ でした"),
  rule("temp.min.yesterday.tie", "yesterday", [kind("fixed"), sign("=")], "昨日の最低気温は、今冬のいちばん低い最低気温に並びました"),
  rule("temp.min.yesterday.record", "yesterday", [kind("fixed"), sign("<")], "昨日の最低気温は、今冬でいちばん低くなりました"),
  rule("temp.min.yesterday.toRecord.atLeast", "yesterday", [kind("lower"), sign(">")], "昨日の最低気温は、今冬のいちばん低い最低気温まで少なくとも {x}℃ ありました"),
  // 期間に欠けがあるので「更新」とは言わない（WT-17）。確かめた日との関係で決め、速報の日が候補にあれば言わない（R5-05）。差 0 は出さない（仕様 10.4）。
  rule("temp.min.yesterday.lowestOfChecked", "yesterday", [kind("lower"), checked("lower")], "昨日の最低気温は、今冬の確かめられた日の中でいちばん低い値でした"),
];
export const MIN_LOW_BY_ID: ReadonlyMap<string, WordRule<MinLowInput>> = new Map(MIN_LOW.map((r) => [r.id, r]));
const MIN_LOW_IDS = MIN_LOW.map((r) => r.id);

/**
 * 札に出す差の上限（12/19 渡辺さん 決定、案 C）：言葉の種類＝言う価値の境目（事実の判定ではない）。
 * 「あと x℃」は見せる差 x がこの値以下のときだけ札にする。並んだ・下回った・確かめた日でいちばん低いは差に関係なく出す。
 * 「少なくとも x℃」は本当の差がもっと大きいかもしれないので札にしない（近いと言えない）。
 */
export const MIN_LOW_CARD_WITHIN = 2;
export const minLowCardShown = (r: { kind: string; wordId?: string; bindings?: Record<string, string | number> }): boolean => {
  if (r.kind !== "accepted" || !r.wordId) return false;
  if (r.wordId.endsWith(".toRecord.atLeast")) return false;
  if (r.wordId.endsWith(".toRecord")) return Number(r.bindings?.x) <= MIN_LOW_CARD_WITHIN;
  return true;
};

/** Worker の札の文：今冬のいちばん低い最低気温との比べ。 */
export const minLowSaid = (s: Stated<OnDay<MinLowInput>>): Said | null => sayState(MIN_LOW_IDS, MIN_LOW_BY_ID, s);
