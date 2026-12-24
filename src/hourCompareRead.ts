// 時刻ごとの比べ（HourCompare）の読み取りの枠で、差を出すか・どの言葉にするかを決める所（段1 比べ、rd-1a）。
// 部品は受け取って描くだけ。ここは 12/11 に部品の中から移しただけで、決め方は変えていない。
import { type NoValueWhy, whyMissing } from "../shared/availability";
import { DEFAULT_LAT_LON, nightHour, radiationNightHour, stationLatLon } from "../shared/sunTimes";
import type { WeatherRow } from "../shared/types";
import type { DetailMetricId } from "./dayDetail";
import { VISIBILITY_TOP } from "./dayDetail";
import { digitsOf } from "./design/format";
import { hourlyExtreme } from "./chartMetrics";
import { type DiffSaid, shownDiffOf, signedDiff } from "./shownDiff";

/** 2 つの値の差。視程は 20（「20 km 以上」）がからむと「…以下・…以上」か、分からない（決まりは値の表と同じ shared/claims/shownDiff.ts） */
export const hourDiff = (metricId: DetailMetricId, unit: string, x: number | null, y: number | null): DiffSaid | null =>
  metricId === "visibility" ? shownDiffOf(x, y, 1, { cap: VISIBILITY_TOP, unit: "km" }) : shownDiffOf(x, y, digitsOf(unit));

/** 対象と比較の同じ時刻の差。比べる日が無いとき・日照時間（h）は出さない */
export const pairDiff = (hasOther: boolean, metricId: DetailMetricId, unit: string, x: number | null, y: number | null): DiffSaid | null =>
  hasOther && unit !== "h" ? hourDiff(metricId, unit, x, y) : null;

/** 手前の期間の代表の言葉：視程は中央値（上限 20 で止まり、霞んだ日に引っぱられるため。2026-11-22 渡辺さん）、ほかは平均 */
export const averageWord = (metricId: DetailMetricId): string => (metricId === "visibility" ? "中央値" : "平均");

/** 中央値は、その時刻に値のあった日の数が期間より少ないときだけ「（5日）」と添える。視程のときだけ */
export function fewDaysNote(metricId: DetailMetricId, counts: (number | null | undefined)[], window: number): string {
  if (metricId !== "visibility") return "";
  const few = counts.filter((n): n is number => n != null && n < window);
  return few.length ? `（${Math.min(...few)}日）` : "";
}

/** 手前との差どうしの差（対象のずれ − 比較のずれ）。視程で 20（以上）がからむと、ずれの差は分からない（null） */
export function devPairDiff(metricId: DetailMetricId, unit: string, main: number | null, avgMain: number | null, other: number | null, avgOther: number | null): DiffSaid | null {
  if (metricId === "visibility" && [main, avgMain, other, avgOther].some((v) => v != null && v >= VISIBILITY_TOP)) return null;
  const dev = (v: number | null, a: number | null) => (v == null || a == null ? null : v - a);
  return signedDiff(dev(main, avgMain), dev(other, avgOther), unit);
}

/**
 * 気象庁の予報（3時間ごと）との差の欄。
 * - diff：同じ時刻の予報があり、観測の値がある（予報の時間どうしは比べない）。
 * - why：予報は近い時刻の値（時刻が違う）しか無い。差は出さず、ⓘ で理由を（DS-05）
 * - none：それ以外（観測の値が無い・予報の時間・予報の点が無い）
 */
export type JmaDiffCell = { kind: "diff"; diff: DiffSaid } | { kind: "why" } | { kind: "none" };
export function jmaDiffCell(p: { observed: number | null; forecastHour: boolean; jmaSame: number | null; jmaNear: string; unit: string }): JmaDiffCell {
  const measured = p.observed != null && !p.forecastHour;
  const diff = measured ? signedDiff(p.observed, p.jmaSame, p.unit) : null;
  if (diff) return { kind: "diff", diff };
  if (p.jmaSame == null && p.jmaNear !== "—" && measured) return { kind: "why" };
  return { kind: "none" };
}

/**
 * 気象庁の予報の、ちょうどその時刻の値（決まり 9・外の審査 R-02：予報との差は同じ時刻どうしだけ）。
 * 3 時間ごとの点の間の時刻は null（近い時刻の値は jmaNearText で見せるが、差には使わない）。
 */
export const jmaSameHour = (points: readonly { hour: number; v: number | null }[], hour: number): number | null => points.find((p) => p.hour === hour)?.v ?? null;

/**
 * 時刻ごとの比べの読み取りで、その時刻の値が無いときの無いわけ（状態の見せ方 S9、12/12 渡辺さん J1）。
 * 正本（whyMissing）にその時刻の行だけを渡す。読み込み中は null（骨組みのまま）。
 * 降水確率は予報だけの項目なので、過ぎた日に無いのは無いわけにしない（null、今までどおり「—」）。体感は気温の書き方で決める。
 */
export function hourValueWhy(x: {
  rows: readonly WeatherRow[];
  hour: number;
  id: DetailMetricId;
  date: string;
  today: string;
  station: string;
  dayState: "empty" | "ready" | "error" | "outside";
  hoursState: "empty" | "ready" | "error" | "outside" | undefined;
}): NoValueWhy | null {
  if (x.id === "probability") return null;
  // 夜の日照・日射の空欄は理由のある空欄（S6）：1 時刻を問うときは印を付けない（12/12：夜 2 時の日照が「欠測」と出ていた、#962 の見落とし）。
  const r = x.rows.find((h) => h.n === x.hour);
  if (r && (x.id === "sun" || x.id === "radiation") && r.raw?.[x.id] === "" && !r.unpublished?.includes(x.id)) {
    const at = stationLatLon(x.station) ?? DEFAULT_LAT_LON;
    if (x.id === "radiation" ? radiationNightHour(x.date, x.hour, at) : nightHour(x.date, x.hour, at)) return null;
  }
  return whyMissing({
    field: x.id === "feel" ? "temp" : x.id,
    date: x.date,
    station: x.station,
    state: x.dayState,
    hoursState: x.hoursState ?? "empty",
    rows: x.rows.filter((r) => r.n === x.hour),
    hourly: true,
    forecast: x.date > x.today,
  });
}

/**
 * 予報の日の札の最高と、グラフの線の最高（表示の矛盾の審査 V02、12/18 渡辺さん「読み取りの欄に両方を並べる」）。
 * 札は気象庁の予報の最高（日の中の最高）、線は Open-Meteo の毎正時の値で、別の量（U6：線の山はふつう 0.5℃ ほど低い）。
 * 差は言わない。札が気象庁の予報の値で、線の 24 時間がそろうときだけ。
 */
export function dayMaxPair(row: WeatherRow | null | undefined, hours: WeatherRow[] | null | undefined): { tag: number; line: number } | null {
  const origin = row?.origin as Record<string, string> | undefined;
  if (row?.type !== "forecast" || origin?.max !== "jma-forecast" || typeof row.max !== "number" || !hours) return null;
  // 線の最高は、日の値を時間から出す共通の道（src/chartMetrics.ts hourlyExtreme）で。24 時間そろうときだけ。
  const line = hours.filter((r) => typeof r.temp === "number").length === 24 ? hourlyExtreme(hours, "temp", "max") : null;
  return line == null ? null : { tag: row.max, line };
}
