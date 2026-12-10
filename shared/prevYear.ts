// 前年の対応の正本（全体レビュー L-01・L-03・C-01、12/9 渡辺さん 案B）。
// 前年のどの日と比べるかを、ここ 1 か所で決める。画面・集計・ここ5年は、ここを通して前年の日を引く。
// 決まり（12/9 渡辺さん 案B）：
// - 同じ曜日：いつも 364 日前（52 週前）。2/29 にも相手がある（前年の 3/1 か 3/2）。旬・曜日・月の概要・比べる画面で同じ。
// - 同じ日付：前年の同じ月日。2/29 には相手が無い（null）。年の概要は 2/29 を前年との比べに入れず、そう添える（年の合計は 366 日のまま）。
import { addDays } from "./dates";

/** 前年同曜日：52 週前（364 日前）。月の概要・旬・曜日のページが使う。 */
export const PREV_SAME_WEEKDAY = 364;

/** 前年同曜日の日（月の概要の側）。2/29 にも相手がある。 */
export const sameWeekdayBack = (d: string): string => addDays(d, -PREV_SAME_WEEKDAY);

/** 前年の同じ日付。2/29 には相手が無い（null）。 */
export const sameDateBack = (d: string): string | null => (d.slice(5) === "02-29" ? null : `${+d.slice(0, 4) - 1}${d.slice(4)}`);

/** 比べる画面の「前年の同じ日付」「前年の同じ曜日」。同じ曜日はいつも 364 日前、同じ日付は 2/29 に相手なし。 */
export function prevYearCompare(target: string, mode: "sameDate" | "sameWeekday"): string | null {
  return mode === "sameWeekday" ? sameWeekdayBack(target) : sameDateBack(target);
}

/**
 * 年の概要の前年の組（全体レビュー L-01）：見ている日々から 2/29 を外し、残りを前年の同じ日付に 1 日ずつ対応させる。
 * a と b は同じ数・同じ順なので、組でそろえた差（pairsOf）に使える。leap は 2/29 を外したか（見ている側か前年の側に 2/29 がある）。
 */
export function sameDatePairs(days: readonly string[]): { a: string[]; b: string[]; leap: boolean } {
  const a = days.filter((d) => d.slice(5) !== "02-29");
  const b = a.map((d) => sameDateBack(d)!);
  const prevLeap = (d: string) => { const y = +d.slice(0, 4) - 1; return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; };
  // 前年の側に 2/29 があり、見ている日々がその前後（2/28 以前と 3/1 以降）をまたぐなら、前年の 2/29 は比べから外れている。
  const spans = a.some((d) => d.slice(5) <= "02-28") && a.some((d) => d.slice(5) >= "03-01");
  const leap = a.length !== days.length || (a.length > 0 && prevLeap(a[0]) && spans);
  return { a, b, leap };
}

/** k 年前の同じ月日（shared/recent.ts から移した。"2026-11-10" → "2025-11-10"）。2/29 は比べる日に入らない（compareDays が外す）。 */
export function yearsBack(d: string, k: number): string {
  return `${+d.slice(0, 4) - k}${d.slice(4)}`;
}
