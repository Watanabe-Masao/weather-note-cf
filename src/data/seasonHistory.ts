// 季節の各年の日ごとの値（/api/season-history、12/11 道B の年の並び）。サーバーの表は定時に埋まっていくので、30 分で取り直す。
// まだ表が無い・地点に無いときは null（画面は年の並びを出さず、そう書く）。
import { useQuery } from "@tanstack/react-query";
import type { SeasonHistoryResponse, SeasonStart } from "../../shared/seasonHistory";

const fetchSeasonHistory = (station: string, start: SeasonStart) =>
  fetch(`/api/season-history?station=${encodeURIComponent(station)}&start=${start}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<SeasonHistoryResponse>;
  });

export function useSeasonHistory(station: string, start: SeasonStart): { data: SeasonHistoryResponse | null; loading: boolean; failed: boolean } {
  const q = useQuery({ queryKey: ["season-history", station, start], queryFn: () => fetchSeasonHistory(station, start), staleTime: 30 * 60_000 });
  return { data: q.data ?? null, loading: q.isPending, failed: q.isError };
}
