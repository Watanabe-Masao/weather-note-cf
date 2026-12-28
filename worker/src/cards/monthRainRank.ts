// 「今月の雨」の札に添える 1 行（12/28 渡辺さん「3つとも作る」）：雨の日の数が、1978 年からの同じ月・同じ日数の中で 3 番目までに入る日だけ。
// 札そのものではない。画面は「今月の雨」の札が出ている日だけ、その中に描く。
import { monthRainRankState } from "../../../shared/claims/cardStates";
import { monthRainRankLeftSaid, monthRainRankSaid } from "../../../shared/words/monthRainRank";
import type { CardFacts, SaidCard } from "./card";

export const monthRainRank = (f: CardFacts): SaidCard | null => {
  const s = monthRainRankState(f.today, f.station, f.past);
  if (s === null) return null;
  const main = monthRainRankSaid(s);
  if (main === null) return null;
  const left = monthRainRankLeftSaid(s);
  return { card: "monthRainRank", main, more: left === null ? [] : [left], basis: [], figure: null };
};
