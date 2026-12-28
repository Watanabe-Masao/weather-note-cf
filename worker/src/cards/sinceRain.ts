// 1978 年からの順位の札（雨の量、12/28 渡辺さん「3つとも作る」）：昨日の値が、前後 7 日の月日の中で重さの線の順位までに入る日だけ。
import { sinceRankRainState } from "../../../shared/claims/cardStates";
import { sinceRankWeighed } from "../../../shared/weight/sinceRank";
import { sinceRankAboveSaid, sinceRankBasisSaid, sinceRankLeadSaid, sinceRankNoteSaid, sinceRankPointSaid } from "../../../shared/words/sinceRank";
import type { CardFacts, SaidCard } from "./card";

export const sinceRain = (f: CardFacts): SaidCard | null => {
  const s = sinceRankRainState(f.today, f.station, f.past);
  if (s === null) return null;
  const w = sinceRankWeighed(s.say);
  const main = sinceRankLeadSaid(w);
  if (main === null) return null;
  const point = sinceRankPointSaid(w);
  if (point === null) return null;
  const basis = sinceRankBasisSaid(w);
  const above = sinceRankAboveSaid(w);
  const note = sinceRankNoteSaid(w);
  return { card: "sinceRain", main, more: [point], basis: [basis === null ? [] : [basis], above === null ? [] : [above], note === null ? [] : [note]].flat(), figure: s.figure };
};
