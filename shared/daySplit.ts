// 今日のたまる量（雨・日照）を「ここまでの観測」と「このあとの予報」に分けたもの（2026-12-25 渡辺さん、雨の日の実機：日の予報 30.8mm と、
// 観測 22.0＋残りの予報 16.5 が同じ画面で食い違っていた）。今日の行の量は、この 2 つの和（src/data/observed.ts overlayObserved）。
// 1〜24 時の値が全部そろい、観測が 1 時から途切れずに続くときだけ分ける。1 時間でも欠けたら分けない（欠けを 0 と数えない）。
import type { SinceHour } from "./liveExtremes";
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
  /** 正時のあとの 10 分ごとの量も seen に入れたときの、観測の時刻（"14:20"）。 */
  at?: string;
}

const DIGITS: Record<SplitItem, number> = { rain: digitsOf("mm"), sun: digitsOf("h") };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

type Latest = Readonly<Record<string, unknown>> | null | undefined;
/** 最新の観測が、正時 upTo のあとに増えた量を持っていれば、その量と観測の時刻。日や正時が合わない・欠けた項目は null。 */
export function sinceHour(latest: Latest, date: string, upTo: number, item: SplitItem): { v: number; at: string } | null {
  const since = latest?.date === date ? (latest.since as SinceHour | undefined) : undefined;
  const v = since?.from === upTo ? num(since[item]) : null;
  const at = latest?.observedAt;
  return v == null || typeof at !== "string" || !/^\d{2}:\d{2}$/.test(at) ? null : { v, at: at.replace(/^0/, "") };
}
/** 今の 1 時間の予報のうち、まだ観測していない分（もう予報より多ければ 0）。1 日の量は、観測が予報を超えるまで変わらない。 */
export const leftOfHour = (forecast: number, seen: number): number => Math.max(0, forecast - seen);

/**
 * 「このあと」を数えるための時間の行：今の 1 時間の予報の雨・日照を、まだ観測していない分にする（ここまでの分と 2 度数えない）。
 * 雨の行（shared/claims/daySummary.ts）と「ここまで／このあと」（shared/claims/todaySplit.ts）が使い、1 日の量（splitHours）と合う。
 */
export function leftHours<R extends WeatherRow>(rows: readonly R[], latest: Latest): R[] {
  const from = (latest?.since as SinceHour | undefined)?.from;
  if (from == null) return [...rows];
  return rows.map((r) => {
    if (r.n !== from + 1 || r.type !== "forecast") return r;
    const left = (["rain", "sun"] as const).flatMap((k) => {
      const [v, more] = [num(r[k]), sinceHour(latest, r.date, from, k)];
      return v == null || !more ? [] : [[k, roundJma(leftOfHour(v, more.v), DIGITS[k])] as const];
    });
    return left.length ? { ...r, ...Object.fromEntries(left) } : r;
  });
}

/** 時間の行から分ける。分けられなければ null。latest があれば、正時のあとの 10 分ごとの量も「ここまで」に入れる。 */
export function splitHours(hours: readonly WeatherRow[], item: SplitItem, latest: Latest = null): DaySplit | null {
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
  const next = at.get(upTo + 1);
  const more = next ? sinceHour(latest, next.date, upTo, item) : null;
  if (more) {
    const v = num(next![item])!;
    seen += more.v;
    rest += leftOfHour(v, more.v) - v;
  }
  return upTo || more ? { ...(more ? { at: more.at } : {}), upTo, seen: roundJma(seen, DIGITS[item]), rest: roundJma(rest, DIGITS[item]) } : null;
}
/** 1 日の量：見せている 2 つの数の和（38.5 ＝ 22.0 ＋ 16.5 が、画面の上でも合う）。 */
export const splitTotal = (s: DaySplit, item: SplitItem): number => roundJma(s.seen + s.rest, DIGITS[item]);
/** 今日の行が持つ分け方。無い日（過ぎた日・先の日・時間がそろわない今日）は null。 */
export const splitOf = (row: WeatherRow | null | undefined, item: SplitItem): DaySplit | null => (row?.split as Partial<Record<SplitItem, DaySplit>> | undefined)?.[item] ?? null;
