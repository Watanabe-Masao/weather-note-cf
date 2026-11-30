// 向こう1か月の見通し（/api/month-forecast、2026-11-30）：気象庁の地方１か月予報のいちばん新しい発表。発表は週1回なので、30分は取り直さない。
import { useQuery } from "@tanstack/react-query";
import type { MonthForecastResponse } from "../../shared/monthForecast";

const fetchIt = (station: string) =>
  fetch(`/api/month-forecast?station=${encodeURIComponent(station)}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<MonthForecastResponse>;
  });

/** 読めた1か月予報。まだ無い・読めない・取れなかったときは null（画面は出さない）。 */
export function useMonthForecast(station: string, on = true): MonthForecastResponse | null {
  const q = useQuery({ queryKey: ["month-forecast", station], queryFn: () => fetchIt(station), staleTime: 30 * 60_000, enabled: on });
  return q.data?.supported && q.data.forecast ? q.data : null;
}
