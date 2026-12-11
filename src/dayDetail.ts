// Day detail: the 24 hourly values of one day next to its partner day.
//
// Two views: 実測 (the published values: temperature, rain, humidity, wind, sunshine) and
// 肌感 (this app's 肌感（日なた） / 肌感（日かげ）, with the five feel levels behind it).

import { isInsufficient } from "../shared/availability";
import { type FeelSettings, feelOf, MJ_PER_HOUR_TO_W, radiationOf } from "../shared/feel";
import { sunshineRadiation } from "../shared/mrt";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import type { MetricId } from "./metrics";
import { formatValue, signedDiff, sunshineMinutes } from "./design/format";

export type DetailView = "measured" | "feel";
export type DetailMetricId = "temp" | "rain" | "snow" | "probability" | "humidity" | "visibility" | "wind" | "radiation" | "sun" | "pressure" | "feel";

export interface DetailMetric {
  id: DetailMetricId;
  label: string;
  unit: string;
  chart: "line" | "bar";
  /** Lowest value the axis must include (bars and amounts start at zero). */
  floor?: number;
  /** Fixed top of the axis, when the value has one (sunshine is at most one hour). */
  ceiling?: number;
}

export const MEASURED: DetailMetric[] = [
  { id: "temp", label: "気温", unit: "℃", chart: "line" },
  { id: "rain", label: "降水量", unit: "mm", chart: "bar", floor: 0 },
  { id: "snow", label: "降雪", unit: "cm", chart: "bar", floor: 0 },
  { id: "probability", label: "降水確率", unit: "%", chart: "bar", floor: 0, ceiling: 100 },
  { id: "humidity", label: "湿度", unit: "%", chart: "line" },
  // 視程（見通しの距離）：気象台の視程計（高知など）と予報（モデル）。どちらも 20 km で止まる（それより遠くは 20）。
  { id: "visibility", label: "視程", unit: "km", chart: "line", floor: 0, ceiling: 20 },
  { id: "wind", label: "風速", unit: "m/s", chart: "line", floor: 0 },
  // 全天日射量: the sun's warming power (direct plus scattered light); what 肌感（日なた） uses.
  { id: "radiation", label: "日差し", unit: "MJ/㎡", chart: "bar", floor: 0 },
  // 日照時間: minutes of direct sunshine in the hour — a record of "was it sunny". The item 日照
  // (日照時間と明るさ) shows it with the hour's 明るさ, which is computed from it.
  { id: "sun", label: "日照", unit: "h", chart: "bar", floor: 0, ceiling: 1 },
  { id: "pressure", label: "気圧", unit: "hPa", chart: "line" },
];

// 肌感 is an index on a ℃-wide scale, not a temperature (D18): its axis says 肌感, its values have no ℃.
export const FEEL_METRIC: DetailMetric = { id: "feel", label: "肌感", unit: "肌感", chart: "line" };

/** 視程の上限（km）：観測（視程計）も予報（画面）もここで止まる。 */
export const VISIBILITY_TOP = 20;

/**
 * 上限つきの値の差（上限 cap は「それ以上」：視程の 20 km）。12/4 のレビューで決めた決まり（値の表・差の 1 文と同じ）：
 * - どちらも上限 → 差は「不明」
 * - 片方だけ上限 → 下の端どうしの差を、表の桁で**切り捨て**（言い切れる大きさだけ）。上限の側が a なら「+7.9以上」、b なら「−7.9以下」
 *   （20 km以上と 12.04 km は +7.9以上。切り捨ての前に丸めない）
 * - 切り捨てると 0 以下（20 km以上と 19.97 km）→ 向きは分かるが大きさは言えないので「長い（差は不明）」「短い（差は不明）」
 * - 上限かは丸める前の値で見る（19.97 は上限ではない）。どちらも上限の下なら、ふつうの表示の差（signedDiff）
 * - 片方が欠けたら ""（差を出さない）
 * 12/12 段1 比べ（外の審査 R-01）：時刻ごとの読み取りだけが、丸めてから引いて「+8.0以上」「±0以上」と出していたのを、ここへまとめた。
 */
export function cappedDiff(a: number | null, b: number | null, digits: number, cap: number, words: readonly [string, string]): string {
  if (a == null || b == null) return "";
  if (a < cap && b < cap) return signedDiff(a, b, digits);
  if (a >= cap && b >= cap) return "不明";
  const k = 10 ** digits;
  const least = Math.floor((a >= cap ? cap - b : cap - a) * k + 1e-9) / k;
  if (least <= 0) return `${a >= cap ? words[0] : words[1]}（差は不明）`;
  return a >= cap ? `+${formatNumber(least, digits)}以上` : `−${formatNumber(least, digits)}以下`;
}

/** 視程の a − b（時刻ごとの比べの読み取り）。決まりは cappedDiff（値の表・差の 1 文と同じ）。 */
export const visibilityDiff = (a: number | null, b: number | null): string => cappedDiff(a, b, 1, VISIBILITY_TOP, ["長い", "短い"]);

export const detailMetric = (id: DetailMetricId) => (id === "feel" ? FEEL_METRIC : MEASURED.find((m) => m.id === id)!);

/** The detail opens on what the table was showing (its nearest hourly item). */
export function initialDetailMetric(metric: MetricId): DetailMetricId {
  switch (metric) {
    case "rain":
    case "radiation":
    case "humidity":
    case "visibility":
    case "wind":
    case "pressure":
      return metric;
    case "light":
      return "sun";
    default:
      return "temp";
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface HourPoint {
  /** Hour 1–24 (JMA style: the value at the end of the hour). */
  hour: number;
  v: number | null;
  forecast: boolean;
  /**
   * 観測の時間で、値が予報から借りたもの（正本管理が `origin` に予報と記した欄。日射なら solar）。予報の時間（forecast）とは別。
   * 測った値だけで作るもの（手前の平均）は外し、画面では補った値として見せる（12/4 潜在バグ監査 A3・B）。
   */
  lent?: boolean;
  /**
   * 値が資料不足（「]」、DS-10）の観測から来たもの。体感は気温・湿度・風速のどれか、日射は日射の欄。点の値は残し（グラフ・表は
   * 今までどおり）、統計（手前の平均・中央値）は外す（外部レビュー第8回 R8-05）。
   */
  insufficient?: boolean;
  /** For a value made from several days (手前の平均・中央値): how many days had a value at this hour. */
  n?: number;
  /** その値は下の端（「以上」）：打ち切りのある値（視程の 20km）から作った中央値が確定しないとき（WPE ER-03）。 */
  atLeast?: boolean;
}

/** Twenty-four points for one day; missing hours are null (the line breaks, never interpolated). */
/** `station`: where the sun is, for 日なた's radiation from sunshine (#103). */
export function hourSeries(rows: WeatherRow[], id: DetailMetricId, s: FeelSettings, station: string | null = null): HourPoint[] {
  const byHour = new Map(rows.map((r) => [r.n, r]));
  return Array.from({ length: 24 }, (_, i) => {
    const hour = i + 1;
    const r = byHour.get(hour);
    if (!r) return { hour, v: null, forecast: false };
    const forecast = r.type === "forecast";
    const radiation = radiationOf(r);
    const v =
      id === "feel"
        ? feelOf(r.temp, r.humidity, r.wind, forecast, s, sunshineRadiation(r, station))
        : id === "radiation"
          ? // JMA gives MJ/㎡ per hour, the forecast W/㎡: shown in JMA's unit.
            radiation == null
            ? null
            : +(radiation / MJ_PER_HOUR_TO_W).toFixed(2)
          : num((r as Record<string, unknown>)[id]);
    const origin = (r.origin as Record<string, string> | undefined) ?? {};
    const lent =
      !forecast &&
      (id === "radiation" ? typeof r.solar === "number" && (origin.solar === "forecast" || r.solarSource === "forecast") : id !== "feel" && origin[id] === "forecast");
    const rough = (id === "feel" ? ["temp", "humidity", "wind"] : id === "radiation" ? ["radiation", "solar"] : [id]).some((k) => isInsufficient(r, k));
    return { hour, v, forecast, ...(lent ? { lent } : {}), ...(rough ? { insufficient: true } : {}) };
  });
}

/** 時間ごとのグラフの面の網かけ：予報の時間（"forecast"）か、観測の時間で値を予報から借りたもの（"lent"、補完）。 */
export type HourHatch = "forecast" | "lent";

/**
 * その時間（1–24）の網かけ。どちらかの日が予報の時間なら予報、そうでなく、どちらかの日の値が予報から借りたものなら補完。
 * 網かけは「値が予報から来た」の印（design-system「背景は予報だけ」）：借りた値も同じ網で、上端の名前だけ「補完」（12/4 潜在バグ監査 B）。
 */
export function hourHatch(main: HourPoint[], second: HourPoint[] | null, hour: number): HourHatch | null {
  const pts = [main[hour - 1], second?.[hour - 1]];
  if (pts.some((p) => p?.forecast)) return "forecast";
  if (pts.some((p) => p?.lent && p.v != null)) return "lent";
  return null;
}

/** 網かけのある時間と、その名前（予報・補完）を書くか（同じ種類が続くときは最初の時間だけ）。 */
export function hatchRuns(main: HourPoint[], second: HourPoint[] | null): { hour: number; kind: HourHatch; first: boolean }[] {
  const out: { hour: number; kind: HourHatch; first: boolean }[] = [];
  for (let h = 1; h <= 24; h++) {
    const kind = hourHatch(main, second, h);
    if (kind) out.push({ hour: h, kind, first: h === 1 || hourHatch(main, second, h - 1) !== kind });
  }
  return out;
}

/** 読み取りの欄の値の後ろの印：予報から借りた値は「＊」（下に lentNote）。 */
export const lentMark = (p: HourPoint | undefined): string => (p?.lent && p.v != null ? "＊" : "");

/** 借りた値の注記（BandMap・根拠のシートと同じ言い方。日差しの値は日射）。 */
export const lentNote = (m: DetailMetric): string => `＊${m.id === "radiation" ? "日射" : m.label}は予報の値で補った値`;


/** The hour to point at first: the latest observed hour today, otherwise the warmest hour. */
export function initialHour(points: HourPoint[], isToday: boolean, nowHour: number): number {
  if (isToday) return Math.min(24, Math.max(1, nowHour));
  let best: HourPoint | null = null;
  for (const p of points) if (p.v != null && (best == null || p.v > best.v!)) best = p;
  return best?.hour ?? 14;
}

/** Value range for the axis, padded so lines never touch the edges. */
export function axisRange(values: number[], m: DetailMetric): { lo: number; hi: number } {
  let lo = values.length ? Math.min(...values) : 0;
  let hi = values.length ? Math.max(...values) : 1;
  if (m.floor != null) lo = Math.min(lo, m.floor);
  if (m.ceiling != null) hi = Math.max(hi, m.ceiling);
  const pad = Math.max((hi - lo) * 0.12, m.unit === "℃" || m.unit === "肌感" ? 1 : m.unit === "h" ? 0 : m.unit === "MJ/㎡" ? 0.1 : 0.5);
  if (m.floor == null || lo < m.floor) lo -= pad;
  if (m.ceiling == null) hi += pad;
  if (hi <= lo) hi = lo + 1;
  return { lo, hi };
}

/** Hourly values: sunshine in minutes, radiation with two decimals, the rest by the unit's rule. */
export function formatDetail(v: number | null, m: DetailMetric): string {
  if (m.unit === "h") return sunshineMinutes(v);
  // 視程の 20 は「20 km 以上」（視程計の上限で止まった値）：実際の 20 と区別して「20.0+」。
  if (m.id === "visibility" && v != null && v >= VISIBILITY_TOP) return `${formatNumber(VISIBILITY_TOP, 1)}+`;
  return formatValue(v, m.unit, true);
}


export { signedDiff } from "./design/format";
