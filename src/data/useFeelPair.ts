// 「比べる」と「日ごと」のページの札「体感が変わったわけ」の答え（/api/feel-pair）。計算はサーバーで、画面は描くだけ。
import { useQuery } from "@tanstack/react-query";
import { FEEL_COMPARE_VERSION, type FeelPair } from "../../shared/claims/feelReason";
import { fetchJson, unreadable } from "./fetchJson";

/** 今日が入る比べは、観測が 1 時間ごとに増えるので取り直す（札「今日」と同じ間）。 */
const AGAIN_MS = 10 * 60_000;

async function load(station: string, base: string, target: string): Promise<FeelPair> {
  const a = await fetchJson<FeelPair>(`/api/feel-pair?station=${station}&base=${base}&target=${target}`);
  // 版・地点・2 つの日が、頼んだ物と同じ答えだけを描く
  if (a.version !== FEEL_COMPARE_VERSION || a.station !== station || a.base !== base || a.target !== target) throw unreadable();
  return a;
}

/** answer が無いときは、読み込み中（waiting）か、取れなかったか。 */
export function useFeelPair(station: string, base: string, target: string, today: string): { answer: FeelPair | null; waiting: boolean } {
  const live = base === today || target === today;
  const q = useQuery({
    queryKey: ["feel-pair", station, base, target],
    queryFn: () => load(station, base, target),
    staleTime: AGAIN_MS / 2,
    ...(live ? { refetchInterval: AGAIN_MS } : {}),
  });
  return { answer: q.data ?? null, waiting: !q.data && q.fetchStatus === "fetching" };
}
