// 前年の対応の正本（全体レビュー L-01・L-03・C-01、12/9 渡辺さん 案B）。
// 前年のどの日と比べるかを、ここ 1 か所で決める。画面・集計・ここ5年は、ここを通して前年の日を引く。
// 決まり（12/9 渡辺さん 案B）：
// - 同じ曜日：いつも 364 日前（52 週前）。2/29 にも相手がある（前年の 3/1 か 3/2）。旬・曜日・月の概要・比べる画面で同じ。
// - 同じ日付：前年の同じ月日。2/29 には相手が無い（null）。
// - 年の概要（暦の決まり 段 2、12/10）：暦どおりの期間で比べる（366 日と 365 日）。2/29 は相手の無い日として、値があれば足す。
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
 * k 年前の同じ期間（暦の決まり、12/10 渡辺さん「記録は暦で」、設計審査 L-02）：とびの無い日々（月・年まるごと、途中まで）の
 * 始まり〜終わりの月日を k 年前の年に当て、その年の暦の日をすべて返す。2/29 はその年にあれば入る。
 * 終わりがその月の末日なら、k 年前もその月の末日まで（平年の 2/28 まで → うるう年の 2/29 まで）。
 */
export function sameRangeBack(days: readonly string[], k: number): string[] {
  if (!days.length) return [];
  const s = [...days].sort();
  const [first, last] = [s[0], s[s.length - 1]];
  const y = +first.slice(0, 4) - k;
  const monthEnd = (d: string) => addDays(d, 1).slice(8) === "01";
  const toMd = monthEnd(last) ? `${last.slice(5, 7)}-31` : last.slice(5);
  const out: string[] = [];
  for (let d = `${y}-${first.slice(5) === "02-29" ? "03-01" : first.slice(5)}`; d.startsWith(String(y)) && d.slice(5) <= toMd; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * 年の概要の前年の組（全体レビュー L-01、暦の決まり 段 2）：見ている日々と、前年の同じ期間（暦の日すべて、sameRangeBack）。
 * a と b は同じ日付どうしの組（同じ数・同じ順。pairsOf の組）。onlyA・onlyB は相手の無い日（2/29）：欠けではないので、
 * 値があればその側に足して比べる（決定 a）。prevDays は前年の側の暦の日すべて（前年の列の値に使う）。leap は相手の無い日があるか。
 */
export function sameDatePairs(days: readonly string[]): { a: string[]; b: string[]; onlyA: string[]; onlyB: string[]; prevDays: string[]; leap: boolean } {
  const prevDays = sameRangeBack(days, 1);
  const prevSet = new Set(prevDays);
  const a: string[] = [];
  const b: string[] = [];
  const onlyA: string[] = [];
  for (const d of days) {
    const back = sameDateBack(d);
    if (back && prevSet.has(back)) {
      a.push(d);
      b.push(back);
    } else onlyA.push(d);
  }
  const bSet = new Set(b);
  const onlyB = prevDays.filter((d) => !bSet.has(d));
  return { a, b, onlyA, onlyB, prevDays, leap: onlyA.length + onlyB.length > 0 };
}

/** k 年前の同じ月日（shared/recent.ts から移した。"2026-11-10" → "2025-11-10"）。2/29 は比べる日に入らない（compareDays が外す）。 */
export function yearsBack(d: string, k: number): string {
  return `${+d.slice(0, 4) - k}${d.slice(4)}`;
}
