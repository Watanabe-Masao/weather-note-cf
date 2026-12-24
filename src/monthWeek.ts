// 曜日のページ（src/ui/MonthReview.tsx の WeekDetail）の値。12/12 に WeekDetail.value から移し（#968、移すだけ）、
// 月の表と同じ集計の入口（shared/wpe/public.ts の aggregateOf・pairDiffOf）を通した（P6、意味修正、全体レビュー M-04）：
// 資料不足（気象庁の表の「]」）は平均・合計・日数に入れない。欠けた日は「雨の日でない日」と数えず、日数・合計は「少なくとも」（下限）、
// 平均は「4日中3日の平均」と添える。前年同曜日との差は、両側に値のある日どうしの組で出す（組が足りなければ出さない）。
import type { AggDay, PairDiff } from "../shared/wpe/publicPeriod";
import { aggregateOf, pairDiffOf } from "../shared/wpe/publicPeriod";
import { addDays } from "../shared/dates";
import { formatLower, formatNumber } from "../shared/numbers";
import type { Said } from "../shared/said";
import { pairedDiffSaid, signedDiff } from "./shownDiff";

export type WeekMeasure = "max" | "min" | "rainDays" | "rain" | "sun" | "sunnyDays" | "warmNoon";

/** 項目ごとの意味の台帳の名前（日中の肌感は日の値でないので、ここで数える）。 */
const MEANING: Record<Exclude<WeekMeasure, "warmNoon">, string> = {
  max: "period.maxMean",
  min: "period.minMean",
  rainDays: "period.rainDays",
  rain: "period.rainTotal",
  sun: "period.sunTotal",
  sunnyDays: "period.sunnyDays",
};

/** 曜日（まとめた曜日）の値：v は値（無ければ null）、expected はその曜日の日の数、used は値を使えた日の数、lower は「少なくとも」。 */
export interface WeekVal {
  v: number | null;
  expected: number;
  used: number;
  lower: boolean;
}

const frameOf = (days: readonly AggDay[]) => {
  const s = days.map((d) => d.date).sort();
  return { from: s[0], to: addDays(s[s.length - 1], 1) };
};

/**
 * 曜日の値。days はその曜日の日（日付・行・確定か・取得時刻）、levels は日中の肌感の段（warmNoon のときだけ、days と同じ順。無ければ null）。
 * 平均は、欠けた日があっても使えた日で出す（used < expected を画面が添える）。日数・合計は、欠けた日があれば下限。
 */
export function weekValue(measure: WeekMeasure, station: string, days: readonly AggDay[], levels: readonly (number | null)[] = []): WeekVal {
  const expected = days.length;
  if (!expected) return { v: null, expected, used: 0, lower: false };
  if (measure === "warmNoon") {
    const known = levels.filter((l): l is number => l != null);
    return { v: known.filter((l) => l >= 4).length, expected, used: known.length, lower: known.length < expected };
  }
  const r = aggregateOf(MEANING[measure], station, days, frameOf(days));
  const f = r.result && "finding" in r.result ? r.result.finding : null;
  if (!f) return { v: null, expected, used: 0, lower: false };
  const c = f.claim as { v?: number; n?: number; used?: number };
  const v = (c.v ?? c.n ?? null) as number | null;
  if (!c.used || v == null) return { v: null, expected, used: c.used ?? 0, lower: false };
  // 日照は 1 日あたり：使えた日の合計を使えた日の数で割る（日照は足す量なので、入口は平均を受けない。使えなかった日は「（5日中4日）」で添える）。
  if (measure === "sun") return { v: v / c.used, expected, used: c.used, lower: false };
  return { v, expected, used: c.used, lower: !!f.lower?.length };
}

/**
 * 前年同曜日との差（組でそろえた差）。a・b は同じ数・同じ順（52 週前）。日中の肌感は出さない。組が足りなければ null
 * （欠けた組は予定の組の 10% まで、月の表と同じ線。曜日の 4〜5 日では 1 組でも欠ければ出さない）。日照は 1 日あたりの差。
 */
export function weekPair(measure: WeekMeasure, station: string, a: readonly AggDay[], b: readonly AggDay[]): PairDiff | null {
  if (measure === "warmNoon" || !a.length || a.length !== b.length) return null;
  const r = pairDiffOf(MEANING[measure], station, { a, b }, { a: frameOf(a), b: frameOf(b) });
  const p = r.result && "d" in r.result ? r.result : null;
  return p && measure === "sun" ? { ...p, a: p.a / p.pairs, b: p.b / p.pairs, d: (p.a - p.b) / p.pairs } : p;
}

/** 値の文字：無ければ「—」、下限なら「少なくとも」。日数は整数。 */
// 下限は見せる桁で切り捨てる（12/13 段2 の再審査 SA-R2-04：曜日のページで 82.5 を「少なくとも 83」、1/8 を「少なくとも 13%」と言っていた）。
// 下限が 0 なら「—」（DS-10：無かったと読めるため。12/13 段2 の再審査3 SA-R3-03：「少なくとも 0.0」「少なくとも 0%」と出ていた）。
const lowerZero = (x: WeekVal) => x.lower && x.v === 0;
export const weekText = (x: WeekVal, count: boolean, digits: number): string =>
  x.v == null || lowerZero(x) ? "—" : x.lower ? `少なくとも ${formatLower(x.v, count ? 0 : digits)}` : formatNumber(x.v, count ? 0 : digits);
/** 値に添える日数：日数は「/5」（分母はその曜日の日の数）。平均・合計は、使えなかった日があれば「（5日中4日）」、降水量はいつも日数。 */
export const weekDays = (x: WeekVal, count: boolean, rain: boolean): string =>
  lowerZero(x) ? "" : count ? `/${x.expected}` : x.v != null && x.used < x.expected ? `（${x.expected}日中${x.used}日）` : rain ? `（${x.expected}日）` : "";
/** 差の言葉：組でそろえた差。組が欠けたら「（3日で）」。出せなければ null。 */
export function weekDiff(p: PairDiff | null, digits: number): Said | null {
  const diff = p && signedDiff(p.a, p.b, digits);
  return p && diff && pairedDiffSaid(diff, p.pairs < p.expected ? { days: p.pairs, leap: false } : null);
}

/**
 * まとめた曜日の値の文字（曜日のページの「まとめて比べる」）。日数の項目は日数の割合で、欠けがあれば「少なくとも」
 * （下限の割合）。ほかの項目は値・単位・使った日数（12/13 段1 の再審査 B-R2-05 の RM17 のため、MonthReview から移した。移すだけ）。
 */
export function weekGroupText(x: WeekVal, m: { count?: boolean; digits: number; unit: string }): string {
  if (x.v == null || lowerZero(x)) return "—";
  if (m.count) return x.lower ? `少なくとも ${formatLower((x.v / x.expected) * 100, 0)}%` : `${((x.v / x.expected) * 100).toFixed(0)}%`;
  return `${weekText(x, false, m.digits)}${m.unit}${weekDays(x, false, false)}`;
}
