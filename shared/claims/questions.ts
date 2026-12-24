// 4 つの問いの対応表（段2 工程8a、設計 第5版 柱1）。どの問いの答えを、どの主張から、どの状態の言い方で出すか。
// 段2 では表と試験の形まで（画面の並べ替え・入口の替え方は段3）。表の言い方の例は入力の無い例示（実データで検算した値ではない、R2-03）。
// 決まったこと：今日の答えは前年の同じ日と比べた最高・最低・雨の全部（12/14 渡辺さん、8a）。この先 3 日は前年の同じ日付の最高気温、
// 見せる桁の差で向き、欠けは数えず比べられた組の数を添える（J8）。向きは組で比べた差からだけ（L2・DS-10）。
// 12/18 渡辺さん「比べ方に合わせてください」：今日・この先の相手は、画面では比べ方の相手に合わせる（ここの partner と say は、はじめの比べ方＝前年の同じ日付のとき）。
import { LEAP_DAY_TEXT } from "../calendar";
import type { Partner } from "./types";

export type AnswerState = "normal" | "partial" | "none";

export interface Question {
  id: "today" | "ahead" | "month" | "year";
  name: string;
  /** 答えに使う主張：項目・粒度・比べの相手。 */
  claims: { items: ("max" | "min" | "rain")[]; grain: "day" | "month" | "year"; partner: Partner };
  /** 最初の画面から答えまで押す回数の線（J5）。 */
  taps: 0 | 1;
  /** 答えの状態ごとの言い方の形（段 0）。どの状態でも、相手・向き（か比べられた範囲）・見込み・欠けを段 0 に置く（柱2）。 */
  say: Record<AnswerState, string>;
  /** 比べられないときに言い分けるわけ。 */
  noneWhy: string[];
}

export const QUESTIONS: readonly Question[] = [
  {
    id: "today",
    name: "今日",
    claims: { items: ["max", "min", "rain"], grain: "day", partner: "sameDate" },
    taps: 0,
    say: {
      normal: "今日の最高気温は、前年の同じ日より 4.1℃ 低い見込み",
      partial: "今日ここまでに 24.5℃ を観測。前年の同じ日の最高は 23.8℃（今日の最高はまだ決まっていません）",
      none: "前年の同じ日の記録が無く、比べられません",
    },
    noneWhy: ["前年の記録が無い", "今日の予報をまだ取れていない", `前年に同じ日付が無い（${LEAP_DAY_TEXT}）`],
  },
  {
    id: "ahead",
    name: "この先",
    claims: { items: ["max"], grain: "day", partner: "sameDate" },
    taps: 0,
    say: {
      // 12/17 渡辺さん 案 A：高い・同じ・低いの日の数（0 日の向きは言わない）。画面の文は shared/words/ahead.ts。
      normal: "明日から3日の最高は、前年の同じ日より高い日が2日・低い日が1日の見込み",
      partial: "明日から3日のうち比べられた2日の最高は、前年の同じ日より高い日が1日・低い日が1日の見込み",
      none: "明日から3日は、前年の同じ日と比べられる日がありません",
    },
    noneWhy: ["前年の記録が無い", "予報をまだ取れていない", `前年に同じ日付が無い（${LEAP_DAY_TEXT}）`],
  },
  {
    id: "month",
    name: "今月",
    claims: { items: ["max", "min", "rain"], grain: "month", partner: "sameWeekday" },
    taps: 1,
    say: {
      normal: "11/28 までの雨は、前年同曜日の 28 日より 37.5mm 少ない",
      partial: "11/28 までの雨は少なくとも 82.5mm。前年同曜日と比べられた 27 日では、前年より 0.5mm 少ない",
      none: "前年同曜日と比べられる日が足りません",
    },
    noneWhy: ["前年同曜日の記録が足りない", "今年の記録が足りない"],
  },
  {
    id: "year",
    name: "今年",
    claims: { items: ["max", "min", "rain"], grain: "year", partner: "calendar" },
    taps: 1,
    say: {
      normal: "今年 12/13 までの雨は、前年の同じ期間（347 日）より 152.5mm 多い",
      partial: "今年 12/13 までの雨は少なくとも 2410.0mm。前年と比べられた 340 日では、前年より 120.0mm 多い",
      none: "前年と比べられる日が足りません",
    },
    noneWhy: ["前年の記録が足りない", "今年の記録が足りない"],
  },
];
