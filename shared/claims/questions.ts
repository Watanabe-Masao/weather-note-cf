// 4 つの問いの対応表（段2 工程8a、設計 第5版 柱1）。どの問いの答えを、どの主張から出すか。
// 段2 では表と試験の形まで（画面の並べ替え・入口の替え方は段3）。状態ごとの言い方の例は test/support/questionSay.ts（状態の側は文を持たない）。
// 決まったこと：今日の答えは前年の同じ日と比べた最高・最低・雨の全部（12/14 渡辺さん、8a）。この先 3 日は前年の同じ日付の最高気温、
// 見せる桁の差で向き、欠けは数えず比べられた組の数を添える（J8）。向きは組で比べた差からだけ（L2・DS-10）。
// 12/18 渡辺さん「比べ方に合わせてください」：今日・この先の相手は、画面では比べ方の相手に合わせる（ここの partner と言い方の例は、はじめの比べ方＝前年の同じ日付のとき）。
import type { Partner } from "./types";

export interface Question {
  id: "today" | "ahead" | "month" | "year";
  /** 答えに使う主張：項目・粒度・比べの相手。 */
  claims: { items: ("max" | "min" | "rain")[]; grain: "day" | "month" | "year"; partner: Partner };
  /** 最初の画面から答えまで押す回数の線（J5）。 */
  taps: 0 | 1;
}

export const QUESTIONS: readonly Question[] = [
  {
    id: "today",
    claims: { items: ["max", "min", "rain"], grain: "day", partner: "sameDate" },
    taps: 0,
  },
  {
    id: "ahead",
    claims: { items: ["max"], grain: "day", partner: "sameDate" },
    taps: 0,
  },
  {
    id: "month",
    claims: { items: ["max", "min", "rain"], grain: "month", partner: "sameWeekday" },
    taps: 1,
  },
  {
    id: "year",
    claims: { items: ["max", "min", "rain"], grain: "year", partner: "calendar" },
    taps: 1,
  },
];
