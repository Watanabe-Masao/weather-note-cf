// 図の「いま」の正本（12/26 渡辺さん「今日のグラフはいまの最新の値に合わせるべき」）：「いま」の時刻と値を決めるのはここだけ。
//   - 気温の線には、気象庁の今日ここまでの最高・最低（latest.soFar）の点も通す：札の「ここまで」と図の山が同じ値になる。
//   - 上の「いま」の行（NowCard）と同じ、アメダスのいちばん新しい 10 分ごとの観測（store.getLatest）。
//   - それが無い・その項目が欠けているときだけ、最後の正時の観測を、その時刻のまま使う。時計の時刻は使わない（観測の無い時刻に線を引かない）。
// 図が受け取る型（NowPoint）を作れるのは nowOf だけ。図が自分で「いま」を数えると型で落ちる。
// 10 分ごとの値は図に描くときだけ足す（withNow）。正時の行には混ぜないので、平均・統計・同じ時刻どうしの比べは変わらない。
import type { LiveExtremes } from "../shared/liveExtremes";
import type { HourPoint } from "./dayDetail";

declare const made: unique symbol;
export interface EndPoint {
  readonly t: number;
  readonly v: number;
}
export interface NowPoint {
  /** 0 時からの時間（14:20 なら 14.33…）。 */
  readonly t: number;
  /** その時刻までの、いちばん近い正時（14:20 なら 14。横に並べる正時の値を選ぶとき）。 */
  readonly hour: number;
  /** 観測の時刻（"14:20"）。 */
  readonly at: string;
  /** その時刻の値。1 時間の量（降水・日照）や 10 分ごとには作れない値（肌感・日射）は null：線の位置だけを示す。 */
  readonly v: number | null;
  /** 気温だけ：気象庁のその時点の今日の最高・最低が起きた時刻と値（正時の間の山と谷）。「ここまで」の札と同じ値を、線にも通す。 */
  readonly ends: readonly EndPoint[];
  readonly [made]: true;
}

/** その時刻の値と言える項目。ほか（降水・日照・日射・肌感・PM2.5）は 10 分ごとの点を足さない。 */
const MOMENT: ReadonlySet<string> = new Set(["temp", "humidity", "wind", "pressure", "visibility"]);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const point = (c: { hour: number; min: number }, at: string, v: number | null, ends: EndPoint[] = []) => ({ t: c.hour + c.min / 60, hour: c.hour, at, v, ends }) as unknown as NowPoint;
const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

function clockOf(at: unknown): { hour: number; min: number } | null {
  const m = typeof at === "string" ? /^(\d{2}):(\d{2})$/.exec(at) : null;
  return m && { hour: Number(m[1]), min: Number(m[2]) };
}

/** 最新の観測に入っている、今日ここまでの最高・最低の点。 */
function endsOf(soFar: unknown): EndPoint[] {
  const s = (soFar ?? {}) as LiveExtremes;
  return [s.max, s.min].flatMap((x) => {
    const c = clockOf(x?.at);
    return x && c ? [{ t: c.hour + c.min / 60, v: x.v }] : [];
  });
}

/**
 * その日の図の「いま」。date が今日でない・まだ観測が無いときは null。
 * points はその項目の正時の点（hourSeries）。latest は store.getLatest（date が違えば使わない：日付が変わってすぐの前の日の値）。
 */
export function nowOf(x: { latest: Readonly<Record<string, unknown>> | null | undefined; date: string; today: string; item: string; points: readonly Pick<HourPoint, "hour" | "v" | "forecast">[] }): NowPoint | null {
  if (x.date !== x.today) return null;
  const moment = MOMENT.has(x.item);
  const last = x.points.findLast((p) => !p.forecast && p.v != null);
  const hour = last ? point({ hour: last.hour, min: 0 }, pad(last.hour), moment ? last.v : null) : null;
  const c = x.latest?.date === x.date ? clockOf(x.latest.observedAt) : null;
  if (c == null || (hour && hour.t >= c.hour + c.min / 60)) return hour;
  const v = moment ? num(x.latest?.[x.item]) : null;
  const ends = x.item === "temp" ? endsOf(x.latest?.soFar) : [];
  // 時刻の値の項目が最新の観測で欠けているときは、最後の正時の値を、その時刻で（値と時刻を組み替えない）。
  return moment && v == null && hour ? hour : point(c, x.latest?.observedAt as string, v, ends);
}

/**
 * 線を描くための点の並び：正時の点に「いま」の点を足す。過ぎた時刻に残った予報（最後の観測から「いま」まで）は値を外す。
 * 並びの隣どうしだけをつなぐので、抜けた正時があれば「いま」の点は離れて残る（間を埋めない、DS-05）。
 */
export function withNow<P extends Pick<HourPoint, "hour" | "v" | "forecast">>(points: readonly P[], now: NowPoint | null | undefined): (P | { hour: number; v: number | null; forecast: boolean })[] {
  if (now?.v == null) return [...points];
  const last = points.findLast((p) => !p.forecast && p.v != null)?.hour ?? 0;
  if (last >= now.t) return [...points]; // 正時から作った「いま」（端の点も無い）
  const kept = points.filter((p) => p.hour !== now.t).map((p) => (p.forecast && p.hour > last && p.hour < now.t ? { ...p, v: null } : p));
  const ends = now.ends.filter((e) => e.t !== now.t && !kept.some((p) => p.hour === e.t));
  return [...kept, ...ends.map((e) => ({ hour: e.t, v: e.v, forecast: false })), { hour: now.t, v: now.v, forecast: false }].sort((a, b) => a.hour - b.hour);
}

/**
 * 1 日の線の図に渡す値と、予報の始まり（番号、0 から）。観測の間に残った予報は線に入れない（これからの線は最後の観測より後だけ、B04）。
 */
export function dayLine(points: readonly HourPoint[]): { values: (number | null)[]; forecastFrom: number | null } {
  const last = points.findLastIndex((p) => !p.forecast && p.v != null);
  const from = points.findIndex((p, i) => i > last && p.forecast && p.v != null);
  return { values: points.map((p, i) => (p.forecast && i < last ? null : p.v)), forecastFrom: from < 0 ? null : from };
}
