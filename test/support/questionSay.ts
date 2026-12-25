// 4 つの問い（shared/claims/questions.ts）の名前と、答えの状態ごとの言い方の例。入力の無い例示で、実データで検算した値ではない（R2-03）。
// 画面の文ではない。画面の文と同じ形かは test/ahead-answer.test.ts、決まりに合うかは test/insights/questions.test.ts が確かめる。
import { LEAP_DAY_TEXT } from "../../shared/calendar";
import type { Question } from "../../shared/claims/questions";

export type AnswerState = "normal" | "partial" | "none";

export interface QuestionSay {
  name: string;
  /** 答えの状態ごとの言い方の形（段 0）。どの状態でも、相手・向き（か比べられた範囲）・見込み・欠けを段 0 に置く（柱2）。 */
  say: Record<AnswerState, string>;
  /** 比べられないときに言い分けるわけ。 */
  noneWhy: string[];
}

export const QUESTION_SAY: Readonly<Record<Question["id"], QuestionSay>> = {
  today: {
    name: "今日",
    say: {
      normal: "今日の最高気温は、前年の同じ日より 4.1℃ 低い見込み",
      partial: "今日ここまでに 24.5℃ を観測。前年の同じ日の最高は 23.8℃（今日の最高はまだ決まっていません）",
      none: "前年の同じ日の記録が無く、比べられません",
    },
    noneWhy: ["前年の記録が無い", "今日の予報をまだ取れていない", `前年に同じ日付が無い（${LEAP_DAY_TEXT}）`],
  },
  ahead: {
    name: "この先",
    say: {
      // 12/17 渡辺さん 案 A：高い・同じ・低いの日の数（0 日の向きは言わない）。画面の文は shared/words/ahead.ts。
      normal: "明日から3日の最高は、前年の同じ日より高い日が2日・低い日が1日の見込み",
      partial: "明日から3日のうち比べられた2日の最高は、前年の同じ日より高い日が1日・低い日が1日の見込み",
      none: "明日から3日は、前年の同じ日と比べられる日がありません",
    },
    noneWhy: ["前年の記録が無い", "予報をまだ取れていない", `前年に同じ日付が無い（${LEAP_DAY_TEXT}）`],
  },
  month: {
    name: "今月",
    say: {
      normal: "11/28 までの雨は、前年同曜日の 28 日より 37.5mm 少ない",
      partial: "11/28 までの雨は少なくとも 82.5mm。前年同曜日と比べられた 27 日では、前年より 0.5mm 少ない",
      none: "前年同曜日と比べられる日が足りません",
    },
    noneWhy: ["前年同曜日の記録が足りない", "今年の記録が足りない"],
  },
  year: {
    name: "今年",
    say: {
      normal: "今年 12/13 までの雨は、前年の同じ期間（347 日）より 152.5mm 多い",
      partial: "今年 12/13 までの雨は少なくとも 2410.0mm。前年と比べられた 340 日では、前年より 120.0mm 多い",
      none: "前年と比べられる日が足りません",
    },
    noneWhy: ["前年の記録が足りない", "今年の記録が足りない"],
  },
};
