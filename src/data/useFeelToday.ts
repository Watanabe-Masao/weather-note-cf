// 札「体感が変わったわけ」の答え（/api/feel-today、2026-12-29。計算はサーバーで、画面は描くだけ）。
// 取れた答えは端末に 1 つだけ残す。電波の無い所で開いても、今日の答えなら、取れた時刻つきで出せるように。日が変わった答えは使わない。
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FEEL_COMPARE_VERSION, type FeelToday } from "../../shared/claims/feelReason";
import { fetchJson, unreadable } from "./fetchJson";

const KEY = "weather-note:feel-today";
/** 観測は 1 時間ごと、予報は 1 日に数回変わる。 */
const AGAIN_MS = 10 * 60_000;
/** これより前に取れた答えには、時刻を添える（取り直し 2 回分）。 */
const OLD_MS = 2 * AGAIN_MS;

/** この画面で描いてよい答えか：版・地点・日が同じ。届いた答えも、端末に残した答えも、ここを通す。 */
const own = (a: FeelToday, station: string, today: string) => a.version === FEEL_COMPARE_VERSION && a.station === station && a.today === today;

/** 端末に残した、今日の答えと、取れた時刻。 */
function kept(station: string, today: string): { answer: FeelToday; got: number } | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? "null") as { answer: FeelToday; got: number } | null;
    return k && own(k.answer, station, today) ? k : null;
  } catch {
    return null;
  }
}

async function load(station: string, today: string): Promise<FeelToday> {
  const answer = await fetchJson<FeelToday>(`/api/feel-today?station=${station}`);
  if (!own(answer, station, today)) throw unreadable();
  try {
    localStorage.setItem(KEY, JSON.stringify({ answer, got: Date.now() }));
  } catch {
    // 保存できない端末では、電波の無いときに出せないだけ
  }
  return answer;
}

export interface KeptFrom {
  at: number;
  again: boolean;
}

/** answer が無いときは、読み込み中（waiting）か、取れなかったか。old＝古くなった答えの、取れた時刻（at）と、いま取り直しているか（again）。取り直している間も、新しい答えが届くまでは古いまま。 */
export function useFeelToday(station: string, today: string, on: boolean): { answer: FeelToday | null; waiting: boolean; old: KeptFrom | null } {
  const q = useQuery({
    queryKey: ["feel-today", station, today],
    queryFn: () => load(station, today),
    initialData: () => (on ? kept(station, today)?.answer : undefined),
    initialDataUpdatedAt: () => kept(station, today)?.got,
    staleTime: AGAIN_MS / 2,
    refetchInterval: AGAIN_MS,
    ...(on ? {} : { enabled: false }),
  });
  // 取り直しに失敗し続けると描き直されないので、古くなる時刻に自分で描き直す
  const [, redraw] = useState(0);
  const at = q.dataUpdatedAt;
  useEffect(() => {
    const left = at + OLD_MS - Date.now();
    if (!at || left < 0) return;
    const timer = setTimeout(() => redraw((n) => n + 1), left + 1);
    return () => clearTimeout(timer);
  }, [at]);
  const answer = q.data ?? null;
  const fetching = q.fetchStatus === "fetching";
  return { answer, waiting: !answer && fetching, old: answer && Date.now() - at >= OLD_MS ? { at, again: fetching } : null };
}
