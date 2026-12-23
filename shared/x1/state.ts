// 前後の日の比べの状態（向き・値の種類・見せる差の大きさ・速報）を、X1 の比べ（Compared）から作る。
// 言葉の層（shared/words/maxNear.ts・maxFlow.ts）はこの答えだけを受け取り、X1 の計算を呼ばない（12/23 渡辺さん「ロジックは言葉に依存しない」、
// R8-03 の許す一覧を空にする 1 本目）。ここは言葉も札も知らない。値は X1 の正本（x1DiffClaim・shownDiff）が決めた物を運ぶだけで、比べ直さない。
// 比べと差の主張を別々に渡さない決まり（R4-04）は、1 つの比べからここだけが状態を作ることで守る。
import type { TodayMaxHeld } from "../claims/todayMaxHeld";
import type { Direction, ValueKind } from "../claims/types";
import { x1DiffClaim } from "./claim";
import { type Compared, type Question, shownDiff } from "./question";
import type { X1Value } from "./types";

/** 1 つの比べの状態。 */
export interface NearState {
  q: Question;
  /** 差の主張の値の種類（比べが成り立たなければ unknown）。 */
  kind: ValueKind;
  /** 差の主張の向き（answer.dir）。答えが無ければ null。 */
  dir: Direction | null;
  /** 確定前（速報）の値を含む（R4-05）。 */
  provisional: boolean;
  /** 見せる差の大きさ（両側を見せる桁に丸めてから引く、MK-11）。比べが成り立たなければ null。 */
  shown: number | null;
}

/** 最高気温の 2 日の比べの状態。 */
export type MaxNearState = NearState & {
  /**
   * 明日と今日の比べだけが持つ：今日の最高の予報が、今日ここまでの観測に越えられていないか（shared/claims/todayMaxHeld.ts）。
   * 越えたあとは、今日の側の予報が事実とずれるので「明日は今日より…の予報」と言わない（12/23 外部レビュー 必須 4、DS-06）。
   * 渡さなければ不明で、言わない。
   */
  todayHeld?: TodayMaxHeld;
};

export function nearState(c: Compared): NearState {
  const claim = x1DiffClaim(c);
  return {
    q: c.q,
    kind: claim.value.kind,
    dir: claim.answer?.dir ?? null,
    provisional: claim.marks.provisional === true,
    shown: c.state === "ok" ? Math.abs(shownDiff(c.later, c.earlier).d) : null,
  };
}

/** 最高気温の流れ（昨日 → 今日 → 明日）の材料になる 3 つの比べ。 */
export interface MaxFlowPairs {
  /** 昨日と一昨日（見ている日＝昨日の 1 日前）。 */
  past: Compared;
  /** 今日と昨日（今日 1〜T 時）。 */
  soFar: Compared;
  /** 明日と今日（予報）。 */
  ahead: Compared;
}

type Sign = ">" | "<" | "=";

/** 3 つの比べが全部成り立ったときの、昨日・今日・明日の関係。 */
export interface MaxFlowFacts {
  /** 昨日の値が日の最高の観測で幅なし。 */
  yesterdayFixedDay: boolean;
  /** 今日ここまでの観測の最高が、今日の予報の最高を超えていない（見せる差）。 */
  soFarNotAbove: boolean;
  /** 今日の予報の最高は、昨日の観測の最高より（見せる差の向き）。 */
  todayVsYesterday: Sign;
  /** 明日の予報の最高は、今日の予報の最高より（見せる差の向き）。 */
  tomorrowVsToday: Sign;
  /** 明日と今日の見せる差の大きさ。 */
  tomorrowShown: number;
  /** 昨日の値が確定前（速報）。 */
  yesterdayProvisional: boolean;
  /** 今日か明日の予報が確定前の印を持つ。 */
  forecastProvisional: boolean;
}

export interface MaxFlowState {
  past: Question;
  soFar: Question;
  ahead: Question;
  /** 3 つの比べのどれかが成り立たなければ null。 */
  facts: MaxFlowFacts | null;
}

const signOf = (d: number): Sign => (d > 0 ? ">" : d < 0 ? "<" : "=");
const shown = (later: X1Value, earlier: X1Value) => shownDiff(later, earlier).d;

export function maxFlowState({ past, soFar, ahead }: MaxFlowPairs): MaxFlowState {
  const base = { past: past.q, soFar: soFar.q, ahead: ahead.q };
  if (past.state !== "ok" || soFar.state !== "ok" || ahead.state !== "ok") return { ...base, facts: null };
  const yesterday = past.later;
  const today = ahead.earlier;
  const tomorrow = ahead.later;
  const observed = soFar.later;
  const next = shown(tomorrow, today);
  return {
    ...base,
    facts: {
      yesterdayFixedDay: yesterday.meaning.quantity === "day" && yesterday.knowing.how === "observed" && yesterday.knowing.kind === "fixed",
      soFarNotAbove: observed.knowing.how === "observed" && shown(today, observed) >= 0,
      todayVsYesterday: signOf(shown(today, yesterday)),
      tomorrowVsToday: signOf(next),
      tomorrowShown: Math.abs(next),
      yesterdayProvisional: yesterday.knowing.provisional === true,
      forecastProvisional: today.knowing.provisional === true || tomorrow.knowing.provisional === true,
    },
  };
}
