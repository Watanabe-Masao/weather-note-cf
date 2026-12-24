// 最高気温の札のうち、続きが言える日の分（12/24 渡辺さん「見本の形でつなぐ」）。1 行目は観測の部品、2 行目は予報の部品。
// 言えない日は null：端末が、前からの最高の札（src/ui/todayAnswer/maxLines.ts）を出す。2 枚は同時に出ない。
import { maxRunStates } from "../../../shared/claims/cardStates";
import { maxRunAheadSaid, maxRunCountedSaid, maxRunSeenSaid, maxRunWhySaid } from "../../../shared/words/maxRun";
import type { CardFacts, SaidCard } from "./card";

export const maxFlow = (f: CardFacts): SaidCard | null => {
  const s = maxRunStates(f.today, f.station, f.now, f.recent, f.ahead);
  if (s === null) return null;
  const main = maxRunSeenSaid(s.run);
  if (main === null) return null;
  const ahead = maxRunAheadSaid(s.run);
  const counted = maxRunCountedSaid(s.basis);
  const why = maxRunWhySaid(s.basis);
  return { card: "maxFlow", main, more: ahead === null ? [] : [ahead], basis: [counted === null ? [] : [counted], why === null ? [] : [why]].flat(), figure: s.figure };
};
