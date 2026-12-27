// 海面水温の注（words.ts の seaNote）を、記事のどの節の下に置くか。
import type { LookbackArticle } from "../../../shared/lookback";
import { LOOKBACK_WORDS as W } from "./words";

export type SeaPlace = "top" | "find" | "flow" | "forecast" | "thinking" | "ahead";

/** 海面水温の注を置く所：本文で最初に触れた節（1 記事に 1 つ）。根拠の控えだけで触れた日は置かない。 */
export function seaNotePlace(a: LookbackArticle): SeaPlace | null {
  const th = a.thinking;
  const ah = a.ahead;
  const texts: [SeaPlace, (string | null | undefined)[]][] = [
    ["top", [a.title, a.lead, a.pos]],
    ["find", [a.find.h, ...a.find.p, a.find.note]],
    ["flow", a.flow.flatMap((s) => [s.h, s.p])],
    ["forecast", [a.forecast?.p]],
    ["thinking", th ? [th.q, th.idea, th.against, th.unknown] : []],
    ["ahead", ah ? [...ah.facts.flatMap((f) => [f.k, f.w, f.p]), ah.note] : []],
  ];
  return texts.find(([, ts]) => ts.some((t) => t?.includes(W.seaWord)))?.[0] ?? null;
}
