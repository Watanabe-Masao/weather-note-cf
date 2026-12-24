// 符号つきの差（+1.2・−0.4・±0.0）を書く所の答えを、試験で読む文字にする。画面は Said のまま描く（src/ui/DiffText.tsx）。
// 差を書かないとき（null）の文字は、その欄が出す物（"" か「—」）にそろえる。
import { readSaid, type Said } from "../../shared/said";
import * as board from "../../src/compareBoardRead";
import * as period from "../../src/claimPeriodWords";
import * as hours from "../../src/hourCompareRead";
import * as week from "../../src/monthWeek";
import * as pairs from "../../src/pairDiffRead";
import * as shown from "../../src/shownDiff";

const text = (said: Said | null | undefined, none = "") => (said ? readSaid(said) : none);

export const signedDiff = (...x: Parameters<typeof shown.signedDiff>) => text(shown.signedDiff(...x)?.signed);
export const boardDiffCell = (...x: Parameters<typeof board.boardDiffCell>) => {
  const { diff, apart } = board.boardDiffCell(...x);
  return { text: text(diff?.signed, "—"), apart };
};
export const weekDiff = (...x: Parameters<typeof week.weekDiff>) => text(week.weekDiff(...x), "—");
export const claimDiffText = (...x: Parameters<typeof period.claimDiffText>) => text(period.claimDiffText(...x), "—");
export const devPairDiff = (...x: Parameters<typeof hours.devPairDiff>) => text(hours.devPairDiff(...x)?.signed);
export const jmaDiffCell = (...x: Parameters<typeof hours.jmaDiffCell>) => {
  const c = hours.jmaDiffCell(...x);
  return c.kind === "diff" ? { kind: c.kind, text: text(c.diff.signed) } : c;
};
export const pairShown = (...x: Parameters<typeof pairs.pairSaid>) => text(pairs.pairSaid(...x), "—");
export const pairCell = (...x: Parameters<typeof pairs.pairRead>) => {
  const { diff, ...rest } = pairs.pairRead(...x);
  return { diff: text(diff?.signed, "—"), ...rest };
};
/** 曜日の組の入口も一緒に読めるように（台帳の壊す確かめの式が 1 つの部品から読む）。 */
export { weekPair } from "../../src/monthWeek";
