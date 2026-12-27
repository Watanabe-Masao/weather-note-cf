// きのうの振り返り（毎日の読み物、/api/lookback）の取り置き（2026-12-26）。
// 過ぎた日だけ読む。公開した記事はほとんど変わらないので、30 分は取り直さない。取れなかったとき・無い日は、入口を出さない。
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { LookbackArticle, LookbackDaysResponse, LookbackResponse } from "../../shared/lookback";
import { jstToday, monthOf } from "../../shared/dates";

const fetchLookback = (station: string, date: string) =>
  fetch(`/api/lookback?station=${encodeURIComponent(station)}&date=${date}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<LookbackResponse>;
  });

export const lookbackQuery = (station: string, date: string) =>
  queryOptions({ queryKey: ["lookback", station, date], queryFn: () => fetchLookback(station, date), staleTime: 30 * 60_000 });

/** その日の公開した記事（無い・まだ取れていない・取れなかった・今日や先の日は null）。 */
export function useLookback(station: string, date: string): LookbackArticle | null {
  const on = date < jstToday();
  const q = useQuery({ ...lookbackQuery(station, date), enabled: on });
  const a = on ? (q.data?.article ?? null) : null;
  return a && a.form === 2 ? a : null;
}

const fetchLookbackDays = (station: string, month: string) =>
  fetch(`/api/lookback-days?station=${encodeURIComponent(station)}&month=${month}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<LookbackDaysResponse>;
  });

/** その月の、公開した記事がある日（カレンダーの点）。failed＝確かめられなかった（「記事が無い」とは分ける）。先の月は読まない。 */
export function useLookbackDays(station: string, month: string): { days: ReadonlySet<string>; failed: boolean } {
  const on = month <= monthOf(jstToday());
  const q = useQuery({ queryKey: ["lookback-days", station, month], queryFn: () => fetchLookbackDays(station, month), staleTime: 30 * 60_000, enabled: on });
  return { days: new Set(on ? q.data?.days : []), failed: on && q.isError && !q.data };
}
