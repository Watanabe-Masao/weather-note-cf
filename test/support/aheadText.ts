// この先 3 日の答えの文を、文字で比べるための入口（試験と台帳 C27 が使う）。画面は文字にせず、描く部品 SaidText へ渡す。
import { readSaid } from "../../shared/said";
import { aheadAnswer } from "../../src/aheadAnswer";

type Days = Parameters<typeof aheadAnswer>[1];
/** 今日を 2026-11-10 として言った文。読み込み中（何も言わない）は null。 */
export const aheadText = (days: Days, mode?: Parameters<typeof aheadAnswer>[2], partnerOfToday?: string | null): string | null => {
  const said = aheadAnswer("2026-11-10", days, mode, partnerOfToday);
  return said && readSaid(said);
};
