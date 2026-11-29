// 雨の量（参考）の予報（/api/rain-asof）の取り置き（2026-11-29）。締め切り（選んだ時点）を過ぎた答えは変わらないので、一度取れたら古くならない。
import { useQuery } from "@tanstack/react-query";
import type { RainAsOfResponse } from "../../shared/rainAsOf";

const fetchAsOf = (station: string, date: string, cutoff: string) =>
  fetch(`/api/rain-asof?station=${encodeURIComponent(station)}&date=${date}&cutoff=${encodeURIComponent(cutoff)}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<RainAsOfResponse>;
  });

export interface RainAsOfState {
  r: RainAsOfResponse | null;
  failed: boolean;
}

/** cutoff：締め切り（ISO）。null のあいだは取りに行かない。 */
export function useRainAsOf(station: string, date: string, cutoff: string | null): RainAsOfState {
  const q = useQuery({ queryKey: ["rain-asof", station, date, cutoff], queryFn: () => fetchAsOf(station, date, cutoff!), staleTime: Infinity, enabled: cutoff != null });
  return { r: q.data ?? null, failed: q.isError };
}
