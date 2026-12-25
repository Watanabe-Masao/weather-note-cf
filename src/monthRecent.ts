// 月・年の概要の「ここ5年」との比べ：取りに行く日・比べ・期間の言葉・AI に渡す数。計算の中身は shared/recent.ts。
// 画面は持たない。月の概要（src/ui/MonthReview.tsx）から移した（12/25、移すだけ）。
import { RECENT_LEAP, RECENT_WEIGHTS, RECENT_WITHOUT_2_29, type RecentCompare, recentCompare, type RecentItem, recentLean, roundTo } from "../shared/recent";
import { recentFetchDays } from "../shared/calendar";
import type { WeatherStore } from "./data/store";
import type { ReferenceDef } from "../shared/wpe/reference";
import type { ReviewWire } from "../shared/reviewText";

/**
 * 比べた期間（ER-11、2026-12-03 渡辺さん 案C）：上の数字（その日々）と「ここ5年」の比べ（終わった日だけ・2/29 を除く、DS-12）の
 * 日が違うとき、「ここ5年」に ※ を付け、下に1行で期間を言う。同じなら null（終わった月・年は何も足さない）。
 */
export function recentScope(shown: readonly string[], rc: RecentCompare | null, today: string): string | null {
  if (!rc || !rc.days.length) return null;
  const compared = new Set(rc.days);
  const left = shown.filter((d) => !compared.has(d));
  if (!left.length) return null;
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const span = rc.days.length > 1 ? `${md(rc.days[0])}〜${md(rc.days[rc.days.length - 1])} の${rc.days.length}日` : `${md(rc.days[0])} の1日`;
  const hasToday = left.includes(today);
  const leap = left.some((d) => d.slice(5) === "02-29");
  const notes = [hasToday ? "上の数字は今日の途中まで入っています" : null, leap ? "2/29 は比べに入れていません（相手の無い年があるため）" : null].filter(Boolean);
  return `※ ここ5年との比べは${hasToday ? `昨日まで（${span}）` : ` ${span}`}。${notes.length ? `${notes.join("。")}。` : ""}`;
}

/** 5年前までの同じ日々（取りに行く日）。 */
export const recentDays = (days: readonly string[]) => recentFetchDays([...days].sort(), RECENT_WEIGHTS.length, RECENT_LEAP);

/**
 * ここ5年との比べ（shared/recent.ts の recentCompare：月・年の概要と AI が同じ計算を読む）。
 * 比べるのは終わった日だけ（今日・先の日を除く。2/29 は、期間なら各年の暦どおりに入り、選んだ日々なら外す：ref.recent5@3）。
 * 項目ごとに、比べる日が全部そろった年だけ。読んでいる日があれば null。
 */
export function recentStats(store: WeatherStore | null, station: string, days: readonly string[], today: string, def?: ReferenceDef): RecentCompare | null {
  const rowOf = (d: string) => {
    const s = store?.getDay(station, d);
    if (!s || s.state === "empty") return undefined;
    return s.state === "ready" ? s.row : null;
  };
  const c = recentCompare(days, today, rowOf, def);
  return c && (c.temp.recent || c.rain.recent || c.sun.recent) ? c : null;
}
/**
 * ここ5年の 1 行の言葉（段 3c）：2/29 を外すと幅の言葉が変わる項目に「（2/29 を除くと…）」を添える。
 * 2/29 が比べに入らない期間（2 月の終わりを含まない）では、外した比べを作らない。
 */
export function recentLeanOf(store: WeatherStore | null, station: string, days: readonly string[], today: string, rc: RecentCompare | null): string[] {
  if (!rc) return [];
  const touches = days.some((d) => d.slice(5) >= "02-28" && d.slice(5) <= "03-01");
  return recentLean(rc, touches ? recentStats(store, station, days, today, RECENT_WITHOUT_2_29) : null);
}

/** AI のふりかえりに渡す、ここ5年の比べ（画面と同じ丸めた数）。 */
export function recentWire(c: RecentCompare): ReviewWire["recent"] {
  const one = (x: RecentItem) => (x.target != null && x.recent ? { v: roundTo(x.target, 3), base: roundTo(x.recent.v, 3), lo: x.recent.lo, hi: x.recent.hi, years: x.recent.years.length } : undefined);
  return { days: c.days.length, temp: one(c.temp), rain: one(c.rain), sun: one(c.sun) };
}
