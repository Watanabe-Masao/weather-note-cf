// 雨の降り方の札（12/29 渡辺さん「この形と条件で作る」）：昨日の雨が重さの線以上で、いつ強まったかを言える日だけ。
import { rainShapeStates } from "../../../shared/claims/cardStates";
import { rainShapeWeighed } from "../../../shared/weight/rainShapeCard";
import { rainShapeBarSaid, rainShapeBasisSaid, rainShapeLeadSaid, rainShapePointSaid } from "../../../shared/words/rainShapeCard";
import type { CardFacts, SaidCard } from "./card";

export const rainShape = (f: CardFacts): SaidCard | null => {
  const s = rainShapeStates(f.today, f.station, f.hours, f.past);
  if (s === null) return null;
  const w = rainShapeWeighed(s.say);
  const main = rainShapeLeadSaid(w);
  if (main === null) return null;
  const point = rainShapePointSaid(w);
  if (point === null) return null;
  const basis = rainShapeBasisSaid(s.shape);
  const bar = rainShapeBarSaid(w);
  return { card: "rainShape", main, more: [point], basis: [basis === null ? [] : [basis], bar === null ? [] : [bar]].flat(), figure: s.figure };
};
