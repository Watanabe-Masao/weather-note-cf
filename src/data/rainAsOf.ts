// 前日14時の予報（/api/rain-asof）の取り置き（2026-11-29、#569）。締め切りを過ぎた答えは変わらないので、一度取れたら古くならない。
import { useQuery } from "@tanstack/react-query";
import type { RainAsOfResponse } from "../../shared/rainAsOf";

const fetchAsOf = (station: string, date: string) =>
  fetch(`/api/rain-asof?station=${encodeURIComponent(station)}&date=${date}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<RainAsOfResponse>;
  });

export interface RainAsOfState {
  r: RainAsOfResponse | null;
  failed: boolean;
}

export function useRainAsOf(station: string, date: string): RainAsOfState {
  const q = useQuery({ queryKey: ["rain-asof", station, date], queryFn: () => fetchAsOf(station, date), staleTime: Infinity });
  return { r: q.data ?? null, failed: q.isError };
}
