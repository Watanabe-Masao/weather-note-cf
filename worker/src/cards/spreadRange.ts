// 寒暖差・日照・湿りの端の日の札（12/29 渡辺さん「どの日よりも上か下の日だけ出す」）：昨日の値が、最近 5 年のこの時季のどの日よりも上か下の日だけ。
import { spreadRangeState } from "../../../shared/claims/cardStates";
import { spreadBasisSaid, spreadLeadSaid, spreadPointSaid } from "../../../shared/words/spreadCard";
import type { CardFacts, SaidCard } from "./card";

export const spreadRange = (f: CardFacts): SaidCard | null => {
  const s = spreadRangeState(f.today, f.station, f.past, f.hours);
  if (s === null) return null;
  const main = spreadLeadSaid(s.say);
  if (main === null) return null;
  const point = spreadPointSaid(s.say);
  if (point === null) return null;
  const basis = spreadBasisSaid(s.say);
  return { card: "spreadRange", main, more: [point], basis: basis === null ? [] : [basis], figure: s.figure };
};
