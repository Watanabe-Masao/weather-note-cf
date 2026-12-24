// Worker が決めた今日の札を、画面が読む入口（受け口は todayCards.ts）。
// 答えが届くまでは undefined（前からの札を先に出すと、届いたときに同じ話の札が入れ替わって見えるので、待つ）。
// 取れなかったとき（電波が無い：待たない・エラー）は空：その札だけを出さず、ほかの札はそのまま出す。
// 一度取れた札も、取り直しが 2 回分できないまま古くなったら使わない：札の文は取れた時刻の「今日も上がる見込みです」なので、
// 朝の札が夜に残らないように（12/24 外部レビュー 必須 1）。取り直している間は待ち、失敗・電波なしなら空にする。
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { SaidCard } from "../../shared/cardWire";
import { todayCards } from "./todayCards";

/** 札の元の観測は 1 時間ごと、予報は 1 日に 3 回変わる。開いたままの画面が、変わったあと長く古い札を出さない長さ。 */
const AGAIN_MS = 10 * 60_000;
/** これより前に取れた札は使わない（取り直し 2 回分）。 */
const OLD_MS = 2 * AGAIN_MS;
const NONE: readonly SaidCard[] = [];

export function useTodayCards(station: string, today: string): readonly SaidCard[] | undefined {
  const q = useQuery({ queryKey: ["worker-cards", station, today], queryFn: () => todayCards(today, station), staleTime: AGAIN_MS / 2, refetchInterval: AGAIN_MS, retry: false });
  // 失敗や電波なしでは答えが変わらず描き直されないことがあるので、古くなる時刻に自分で描き直す。
  const [, redraw] = useState(0);
  const at = q.dataUpdatedAt;
  useEffect(() => {
    if (!at) return;
    const timer = setTimeout(() => redraw((n) => n + 1), Math.max(0, at + OLD_MS - Date.now()) + 1);
    return () => clearTimeout(timer);
  }, [at]);
  // 取り直しの様子（取っている・止まっている）は先に読む：読んだ物が変わったときだけ描き直されるため。
  const fetching = q.fetchStatus === "fetching";
  if (q.data && Date.now() - at < OLD_MS) return q.data;
  return fetching ? undefined : NONE;
}
