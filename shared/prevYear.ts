// 前年の対応の正本（全体レビュー L-01・L-03・C-01、12/9 渡辺さん 案B）。
// 前年のどの日と比べるかを、ここ 1 か所で決める。画面・集計・ここ5年は、ここを通して前年の日を引く。
// この段（移すだけ）では、今までの各所の動きをそのまま写している（結果は変わらない）。
// 次の段で 2/29 の意味を直す：同じ曜日はいつも 364 日前（2/29 にも相手あり）、同じ日付は 2/29 に相手なし。
import { addDays } from "./dates";

/** 前年同曜日：52 週前（364 日前）。月の概要・旬・曜日のページが使う。 */
export const PREV_SAME_WEEKDAY = 364;

/** 前年同曜日の日（月の概要の側）。2/29 にも相手がある。 */
export const sameWeekdayBack = (d: string): string => addDays(d, -PREV_SAME_WEEKDAY);

/**
 * 比べる画面の「前年の同じ日付」「前年の同じ曜日」（src/compare.ts の matchDate から移した）。
 * 前年に同じ月日が無い日（2/29）は null。同じ曜日は、前年の同じ日付から ±3 日の同じ曜日（いつも 364 日前になる）。
 */
export function prevYearCompare(target: string, mode: "sameDate" | "sameWeekday"): string | null {
  const t = new Date(Date.parse(`${target}T00:00:00Z`));
  const p = new Date(Date.UTC(t.getUTCFullYear() - 1, t.getUTCMonth(), t.getUTCDate()));
  if (p.getUTCMonth() !== t.getUTCMonth()) return null;
  if (mode === "sameWeekday") {
    let shift = (t.getUTCDay() - p.getUTCDay() + 7) % 7;
    if (shift > 3) shift -= 7;
    p.setUTCDate(p.getUTCDate() + shift);
  }
  return p.toISOString().slice(0, 10);
}

/** 年の概要の前年の同じ日（src/ui/YearReview.tsx から移した）：同じ月日。2/29 は 2/28 に寄せる。 */
export const yearBackDate = (d: string): string => {
  const y = `${+d.slice(0, 4) - 1}${d.slice(4)}`;
  return y.endsWith("02-29") ? y.replace("02-29", "02-28") : y;
};

/** k 年前の同じ月日（shared/recent.ts から移した。"2026-11-10" → "2025-11-10"）。2/29 は比べる日に入らない（compareDays が外す）。 */
export function yearsBack(d: string, k: number): string {
  return `${+d.slice(0, 4) - k}${d.slice(4)}`;
}
