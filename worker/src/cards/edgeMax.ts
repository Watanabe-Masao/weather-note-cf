// いつもと違う時間に出た日の札（12/29 渡辺さん「2℃以上違う日だけ出す」）：昨日の最高気温が日中（9〜18時）の外で出て、その中の値と重さの線以上違う日だけ。
import { edgeMaxState } from "../../../shared/claims/cardStates";
import { edgeTimeWeighed } from "../../../shared/weight/edgeTimeCard";
import { edgeTimeInsideSaid, edgeTimeLeadSaid, edgeTimeLineSaid, edgeTimePointSaid } from "../../../shared/words/edgeTimeCard";
import type { CardFacts, SaidCard } from "./card";

export const edgeMax = (f: CardFacts): SaidCard | null => {
  const s = edgeMaxState(f.today, f.ten, f.past);
  if (s === null) return null;
  const w = edgeTimeWeighed(s.say);
  const main = edgeTimeLeadSaid(w);
  if (main === null) return null;
  const point = edgeTimePointSaid(w);
  if (point === null) return null;
  const inside = edgeTimeInsideSaid(w);
  const line = edgeTimeLineSaid(w);
  return { card: "edgeMax", main, more: [point], basis: [inside === null ? [] : [inside], line === null ? [] : [line]].flat(), figure: s.figure };
};
