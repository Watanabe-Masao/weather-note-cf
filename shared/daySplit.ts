// 今日のたまる量（雨・日照）を「ここまでの観測」と「このあとの予報」に分けたもの（2026-12-25 渡辺さん、雨の日の実機：日の予報 30.8mm と、
// 観測 22.0＋残りの予報 16.5 が同じ画面で食い違っていた）。今日の行の量は、この 2 つの和（src/data/observed.ts overlayObserved）。
// 1〜24 時の値が全部そろい、観測が 1 時から途切れずに続くときだけ分ける。1 時間でも欠けたら分けない（欠けを 0 と数えない）。
import { isInsufficient } from "./availability";
import { roundJma } from "./numbers";
import { digitsOf } from "./shownDigits";
import type { WeatherRow } from "./types";

export type SplitItem = "rain" | "sun";
/** upTo 時までの観測の合計 seen と、その先 24 時までの予報の合計 rest（どちらも見せる桁 0.1 に丸めた値）。 */
export interface DaySplit {
  upTo: number;
  seen: number;
  rest: number;
}

const DIGITS: Record<SplitItem, number> = { rain: digitsOf("mm"), sun: digitsOf("h") };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 時間の行から分ける。分けられなければ null。 */
export function splitHours(hours: readonly WeatherRow[], item: SplitItem): DaySplit | null {
  const at = new Map(hours.map((r) => [r.n, r]));
  let [upTo, seen, rest] = [0, 0, 0];
  for (let n = 1; n <= 24; n++) {
    const r = at.get(n);
    const v = r && !isInsufficient(r, item) ? num(r[item]) : null;
    if (!r || v == null) return null;
    // 観測の行でも、予報から借りた値（origin）は予報の側。
    if (r.type === "forecast" || (r.origin as Record<string, string> | undefined)?.[item] === "forecast") rest += v;
    else if (n !== upTo + 1) return null;
    else [upTo, seen] = [n, seen + v];
  }
  return upTo ? { upTo, seen: roundJma(seen, DIGITS[item]), rest: roundJma(rest, DIGITS[item]) } : null;
}
/** 1 日の量：見せている 2 つの数の和（38.5 ＝ 22.0 ＋ 16.5 が、画面の上でも合う）。 */
export const splitTotal = (s: DaySplit, item: SplitItem): number => roundJma(s.seen + s.rest, DIGITS[item]);
/** 今日の行が持つ分け方。無い日（過ぎた日・先の日・時間がそろわない今日）は null。 */
export const splitOf = (row: WeatherRow | null | undefined, item: SplitItem): DaySplit | null => (row?.split as Partial<Record<SplitItem, DaySplit>> | undefined)?.[item] ?? null;
