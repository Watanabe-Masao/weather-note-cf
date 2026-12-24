// 保存してある記録を、いま使ってよいか（読み戻すときと片付けるときで同じ決まり。store.ts から分けた、2026-12-25）。
import { isFixedDay, isFixedHourlyDay } from "../../shared/fixed";
import type { DayRecord, HourRecord } from "./db";

/** A day kept only for its forecast, once the day is over: nothing left to show. */
export function obsoleteDay(r: Pick<DayRecord, "source" | "date">, today: string): boolean {
  return r.source === "forecast" && r.date < today;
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

export function checkedHours(r: HourRecord, today: string): HourRecord {
  return r.kind === "fixed" && !(r.source === "jma" && isFixedHourlyDay(r.date, r.rows, today)) ? { ...r, kind: "variable" } : r;
}
