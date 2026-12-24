// 月・年の概要の、前の年との差の欄（組でそろえた差、P5c-2）。部品（src/ui/MonthReview.tsx・YearReview.tsx）は受け取って描くだけ。
import type { PairDiff } from "../shared/wpe/publicPeriod";
import type { Said } from "../shared/said";
import { type DiffSaid, pairedDiffSaid, signedDiff } from "./shownDiff";

/** 2/29（相手の無い日）を足して比べたか。 */
const withLeap = (p: PairDiff) => !!p.only && [...p.only.a, ...p.only.b].some((x) => x.used);
/** 比べた日数の言葉（組が欠けたとき）：「364日で」。2/29（相手の無い日）を足していれば「364日と2/29で」（12/10 渡辺さん、画面で気づいた）。 */
const pairDaysText = (p: PairDiff): string => `${p.pairs}日${withLeap(p) ? "と2/29" : ""}で`;
/** タイルの差（組でそろえた差）：組が欠けていれば「（N日で）」を添える。出せなければ null。日数は整数。 */
export function pairSaid(p: PairDiff | null | undefined, unit: string | number): Said | null {
  const diff = p ? signedDiff(p.a, p.b, unit) : null;
  return p && diff ? pairedDiffSaid(diff, p.pairs < p.expected ? { days: p.pairs, leap: withLeap(p) } : null) : null;
}
/**
 * 表の差の欄（全体レビュー B2-08）：組が欠けていれば、その行の差の下に「N日で」と比べた日数を添える（差の欄の幅は広げない）。
 * 片側が「—」（下限 0）や「少なくとも」なのに差だけが「±0」と出て、「両年とも 0 日」と読まれないように。
 */
export const pairRead = (p: PairDiff | null | undefined, unit: string | number): { diff: DiffSaid | null; diffNote?: string } =>
  p ? { diff: signedDiff(p.a, p.b, unit), ...(p.pairs < p.expected ? { diffNote: pairDaysText(p) } : {}) } : { diff: null };
