// 夜の冷え方の札（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）：昨日の 17 時から今朝までの気温の下がりが、前の 30 夜のどれよりも大きい日だけ。
import { nightFallState } from "../../../shared/claims/cardStates";
import { nightFallBeforeSaid, nightFallLeadSaid, nightFallLineSaid, nightFallPointSaid } from "../../../shared/words/nightFallCard";
import type { CardFacts, SaidCard } from "./card";

export const nightFall = (f: CardFacts): SaidCard | null => {
  const s = nightFallState(f.today, f.station, f.nights);
  if (s === null) return null;
  const main = nightFallLeadSaid(s.say);
  if (main === null) return null;
  const point = nightFallPointSaid(s.say);
  if (point === null) return null;
  const before = nightFallBeforeSaid(s.say);
  const line = nightFallLineSaid(s.say);
  return { card: "nightFall", main, more: [point], basis: [before === null ? [] : [before], line === null ? [] : [line]].flat(), figure: s.figure };
};
