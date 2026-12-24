// 今日の「ここまで／このあと」の 1 行と添え書きを、試験で読む文字にする。画面は Said のまま描く（src/ui/TodaySplit.tsx）。
import { readSaid } from "../../shared/said";
import { rainPart, restLine } from "../../src/todaySplit";

export * from "../../src/todaySplit";
/** 明日の最低：文は数から作るので、text は読まない。 */
export type NextLow = { v: number; text?: string };
type Args = Parameters<typeof restLine>;
export function restWord(s: Args[0], group?: Args[1], nextMin: NextLow | null = null, nowTemp?: Args[3]): string {
  const said = restLine(s, group, nextMin && nextMin.v, nowTemp);
  return said ? readSaid(said) : "";
}
export function rainPartNote(...a: Parameters<typeof rainPart>): string {
  const said = rainPart(...a);
  return said ? readSaid(said) : "";
}
