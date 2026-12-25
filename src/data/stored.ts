// 保存してある記録を、いま使ってよいか（読み戻すときと片付けるときで同じ決まり。store.ts から分けた、2026-12-25）。
import { isFixedDay, isFixedHourlyDay } from "../../shared/fixed";
import type { DayRecord, HourRecord } from "./db";
import { UNREADABLE } from "./fetchJson";

/**
 * 頼んだ日と違う日付の行を断る（PR 1278 の外部レビューの勧め）。どの画面も店（store.ts）から行を受け取るので、日付はここだけで確かめる：
 *   - 届いた行：違う日の行が 1 つでも混ざっていれば、その日の答えを丸ごと断る（取れなかったのと同じ扱いで、時間をおいて取り直す）。
 *     0 時をまたいだ瞬間の「今日の観測」は、頼んだときの今日と、届いた行の日が食い違いうる。
 *   - 保存してある行：違う日の日ごとの行は使わずに取り直す。時間の行は、その日の行だけを使う。
 */
export const strayDay = (date: string, row: { date: string } | null | undefined): boolean => !!row && row.date !== date;
export function ownRows<T extends { date: string }>(date: string, rows: T[]): T[] {
  if (rows.some((r) => strayDay(date, r))) throw new Error(UNREADABLE);
  return rows;
}

/** A day kept only for its forecast, once the day is over: nothing left to show. 違う日の行が入った記録も使わない。 */
export function obsoleteDay(r: Pick<DayRecord, "source" | "date" | "row">, today: string): boolean {
  return (r.source === "forecast" && r.date < today) || strayDay(r.date, r.row);
}

/**
 * Hours of a past day kept only for the forecast: nothing left to show. アメダスの観測（source "current"）は残す：
 * 日付が変わっても、気象庁の時間別の表が出て時間ごとに置き換える（decideHours）まで、昨日の観測を出し続ける
 * （2026-12-01 0:03 渡辺さんの実機：日をまたいだ途端に昨日の時間ごとの気温が全部「—」になった。気象庁の表は
 * まだ出ておらず、アメダスの観測を先に捨てていたため）。
 */
export function obsoleteHours(r: Pick<HourRecord, "source" | "date">, today: string): boolean {
  return r.source === "forecast" && r.date < today;
}

/**
 * Stored "fixed" data is checked again by today's rule when read back: data saved under an older,
 * weaker rule (before hours were checked one by one) is treated as not fixed, so it is fetched again
 * and the 正本管理 rules decide.
 */
export function checkedDay(r: DayRecord, today: string): DayRecord {
  return r.kind === "fixed" && !(r.source === "jma" && isFixedDay(r.row, today)) ? { ...r, kind: "variable" } : r;
}

export function checkedHours(held: HourRecord, today: string): HourRecord {
  const r = held.rows.some((x) => strayDay(held.date, x)) ? { ...held, rows: held.rows.filter((x) => !strayDay(held.date, x)) } : held;
  return r.kind === "fixed" && !(r.source === "jma" && isFixedHourlyDay(r.date, r.rows, today)) ? { ...r, kind: "variable" } : r;
}
