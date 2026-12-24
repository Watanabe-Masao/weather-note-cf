// 縮退は別の言葉を選び直すこと（言葉の成立条件の共通仕様 第 3 版 7 章、WS-03・W2-07）。
// 登録のときに機械で断るのは 2 つだけ：縮退先の ID が台帳に無い／縮退先をたどると元に戻る（循環）。
// 縮退先が言うことを増やしていないかは審査で見る（機械では確かめない）。
import type { Verdict } from "./verdict";

export interface FallbackNode {
  id: string;
  fallbackIds: readonly string[];
}

/** 登録の誤り（無ければ空）。ID の重なり・無い縮退先・循環。 */
export function fallbackErrors(rules: readonly FallbackNode[]): string[] {
  const out: string[] = [];
  const by = new Map<string, FallbackNode>();
  for (const r of rules) {
    if (by.has(r.id)) out.push(`言葉の ID が重なっている：${r.id}`);
    by.set(r.id, r);
  }
  for (const r of rules) for (const f of r.fallbackIds) if (!by.has(f)) out.push(`${r.id} の縮退先 ${f} が台帳に無い`);
  // 循環：深さ優先で、たどっている途中の ID に戻ったら循環。
  const state = new Map<string, "open" | "done">();
  const visit = (id: string, path: string[]): void => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "open") {
      out.push(`縮退が循環している：${[...path.slice(path.indexOf(id)), id].join("→")}`);
      return;
    }
    state.set(id, "open");
    for (const f of by.get(id)?.fallbackIds ?? []) if (by.has(f)) visit(f, [...path, id]);
    state.set(id, "done");
  };
  for (const r of rules) visit(r.id, []);
  return out;
}

/**
 * 縮退の並び：元の言葉から ID の順に深さ優先で判定し、最初に成立した言葉と、そこまでたどった元の言葉（above。空なら縮退していない）を返す。どれも成り立たなければ null。
 * 各段の判定は呼ぶ側の関数（その言葉の要る主張と成立条件）で、着いたところで判定し直す。tried は判定した順の ID。
 * 循環は登録で断る前提だが、ここでも 1 度見た ID は判定しない。
 */
export function firstSatisfied(
  start: string,
  rules: ReadonlyMap<string, FallbackNode>,
  judge: (id: string) => Verdict,
): { id: string; above: readonly string[]; tried: string[] } | { id: null; tried: string[] } {
  const tried: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string, above: readonly string[]): { id: string; above: readonly string[] } | null => {
    if (seen.has(id)) return null;
    seen.add(id);
    tried.push(id);
    if (judge(id) === "satisfied") return { id, above };
    for (const f of rules.get(id)?.fallbackIds ?? []) {
      const hit = walk(f, [...above, id]);
      if (hit) return hit;
    }
    return null;
  };
  const hit = walk(start, []);
  return hit ? { ...hit, tried } : { id: null, tried };
}
