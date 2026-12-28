// 季節の始まりの札の寒い側（冬日など）（12/28 渡辺さん「3つとも作る」）：昨日が、はじめて・はじめて 3 日続いた・14 日以上ぶりに当たる日だけ。
import { seasonFirstColdState } from "../../../shared/claims/cardStates";
import { seasonFirstBasisSaid, seasonFirstLeadSaid, seasonFirstNoteSaid, seasonFirstPointSaid } from "../../../shared/words/seasonFirst";
import type { CardFacts, SaidCard } from "./card";

export const firstCold = (f: CardFacts): SaidCard | null => {
  const s = seasonFirstColdState(f.today, f.station, f.past);
  if (s === null) return null;
  const main = seasonFirstLeadSaid(s.say);
  if (main === null) return null;
  const point = seasonFirstPointSaid(s.say);
  if (point === null) return null;
  const basis = seasonFirstBasisSaid(s.say);
  const note = seasonFirstNoteSaid(s.say);
  return { card: "firstCold", main, more: [point], basis: [basis === null ? [] : [basis], note === null ? [] : [note]].flat(), figure: s.figure };
};
