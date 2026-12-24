// Worker が決めた今日の札を、画面が読む入口（受け口は todayCards.ts）。
// 答えが届くまでは undefined（前からの札を先に出すと、届いたときに同じ話の札が入れ替わって見えるので、待つ）。
// 取れなかったとき（電波が無い：待たない・エラー）は空：その札だけを出さず、ほかの札はそのまま出す。
import { useQuery } from "@tanstack/react-query";
import type { SaidCard } from "../../shared/cardWire";
import { todayCards } from "./todayCards";

/** 札の元の観測は 1 時間ごと、予報は 1 日に 3 回変わる。開いたままの画面が、変わったあと長く古い札を出さない長さ。 */
const AGAIN_MS = 10 * 60_000;
const NONE: readonly SaidCard[] = [];

export function useTodayCards(station: string, today: string): readonly SaidCard[] | undefined {
  const q = useQuery({ queryKey: ["worker-cards", station, today], queryFn: () => todayCards(today, station), staleTime: AGAIN_MS / 2, refetchInterval: AGAIN_MS, retry: false });
  return q.isLoading ? undefined : (q.data ?? NONE);
}
