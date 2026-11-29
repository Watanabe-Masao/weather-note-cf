// まとめの文の言い回し（Workers AI、β）の端末の側（2026-11-29）。サーバーは worker/src/summaryText.ts。
//   - ログインした人が、設定で「AI（β）」を選んだときだけ頼む。最初は「ルール」。
//   - 送るのは数字だけ（shared/insights/wire.ts）。返ってきた言い回しは、ここでもう一度検査してから使う
//     （shared/insights/verify.ts。保存された言い回しが、表の今の文とまだ合っているか）。合わない文はルールの文のまま。
//   - 見ている途中で文を差し替えない：保存してあった言い回し（cached）はそのまま出す。いま作った言い回しは、
//     次にその日を開いたときから出す（表のほかの値が後から入るのと同じ「最初の読み込み」だけを許す）。
import { useQuery } from "@tanstack/react-query";
import { useRef, useSyncExternalStore } from "react";
import { verifyLine } from "../../shared/insights/verify";
import type { WireInput } from "../../shared/insights/wire";
import { api, useAccount } from "../account/account";

const KEY = "weather-note:summary-ai";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
/** 設定：まとめの文を AI の言い回しで出すか（この端末だけ。最初は出さない）。 */
export function setSummaryAiPref(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* 保存できない端末では、開いている間だけ */
  }
  for (const l of listeners) l();
}
export const useSummaryAiPref = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => false,
  );

export interface SummaryAiState {
  enabled: boolean;
  model: string | null;
}
/** サーバーで言い回しが使えるか（モデルが決まっているか）。設定の画面が読む。 */
export function useSummaryAiServer(): SummaryAiState | null {
  const me = useAccount().me;
  const q = useQuery({ queryKey: ["summary-ai-state", me?.id ?? null], queryFn: () => api<SummaryAiState & { v: 1 }>("/api/me/summary-text"), staleTime: 10 * 60_000, enabled: me != null });
  return q.data ?? null;
}

interface Res {
  v: 1;
  lines: { rule: string; text: string | null }[] | null;
  model: string | null;
  cached?: boolean;
  reason?: string;
}

/**
 * ルールの文 → 言い回し（検査を通った文だけ）。頼まないとき・まだのとき・作れなかったときは null。
 * wire が null のあいだは頼まない（台風の文がある日、値がまだ無い日）。
 */
export function useSummaryAi(wire: WireInput | null): Map<string, string> | null {
  const me = useAccount().me;
  const pref = useSummaryAiPref();
  const key = wire ? JSON.stringify(wire) : null;
  const on = me != null && pref && key != null;
  const q = useQuery({ queryKey: ["summary-ai", key], queryFn: () => api<Res>("/api/me/summary-text", wire), staleTime: Infinity, gcTime: 30 * 60_000, retry: false, enabled: on });
  // この文（key）を出し始めたとき、もう手元にあったか。無かったなら、いま作った言い回しは次に開いたときから。
  const first = useRef<{ key: string | null; had: boolean }>({ key: null, had: false });
  if (first.current.key !== key) first.current = { key, had: q.data !== undefined };
  if (!on || !q.data?.lines) return null;
  if (!q.data.cached && !first.current.had) return null;
  const map = new Map<string, string>();
  for (const l of q.data.lines) if (l.text && l.text !== l.rule && verifyLine(l.rule, l.text) == null) map.set(l.rule, l.text);
  return map.size ? map : null;
}

/** 管理者：同じ文を候補のモデルに通して見比べる（/api/admin/summary-compare）。 */
export interface CompareRun {
  model: string;
  lines: (string | null)[];
  failed: string[];
  raw: string;
  inTokens: number;
  outTokens: number;
  neurons: number;
  ms: number;
  thinking?: number;
  shape?: string;
  note?: string;
  error?: string;
}
export interface CompareRes {
  v: 1;
  rules: string[];
  results: CompareRun[];
  reason?: "empty" | "off" | "cap";
  used?: number;
  cap?: number;
}
export const compareSummary = (wire: WireInput) => api<CompareRes>("/api/admin/summary-compare", wire);
