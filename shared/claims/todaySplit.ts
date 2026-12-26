// 今日の「ここまで（観測）／このあと（予報）」の値の分け方と、その下の 1 行の状態（文は shared/words/todaySplit.ts、画面は src/ui/TodaySplit.tsx）。
// 「このあと」は残りの時間の予報の値で言い、日の予報の値（表の最高・最低）は入れない（12/16 外部の点検 B02、渡辺さん「する」。
// 前は日の値にそろえていた：2026-11-24 渡辺さん「揃えてください」、withDay）。日の値は表の欄だけ。
import { nextMorningFalls } from "../nextMorning";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import type { WeatherRow } from "../types";
import { type Extreme, observedExtremes } from "./observedSoFar";
import { leftHours, sinceHour } from "../daySplit";
import { meets, TH } from "../weatherThresholds";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface Part {
  from: number;
  to: number;
  hours: number[];
  max: Extreme | null;
  min: Extreme | null;
  /** 気温の「ここまで」の終わり：気象庁のその時点の最高・最低を使ったときの、観測の時刻（"14:20"）。 */
  tempUpTo?: string;
  /** 雨・風の「ここまで」の終わり：正時のあとの 10 分ごとの観測も入れたときの、観測の時刻。 */
  rainUpTo?: string;
  rain: number | null;
  /** 雨の値がそろった時刻（1〜24）。「このあと 0.5mm 以上の雨の予報はありません」は、このあとの時刻が全部そろったときだけ（12/12 渡辺さん、言い方は 12/13 J3）。 */
  rainHours?: number[];
  /** 気温の値がある時刻（1〜24）。「このあと」の気温の幅が、予報のある時間の分だけかを言うため（12/16 B02）。 */
  tempHours?: number[];
  wind: Extreme | null;
}

function part(rows: WeatherRow[]): Part | null {
  if (!rows.length) return null;
  let max: Part["max"] = null;
  let min: Part["min"] = null;
  let rain: number | null = null;
  let wind: Part["wind"] = null;
  const rainHours: number[] = [];
  const tempHours: number[] = [];
  for (const r of rows) {
    const t = num(r.temp);
    if (t != null) tempHours.push(r.n);
    if (t != null && (!max || t > max.v)) max = { v: t, n: r.n };
    if (t != null && (!min || t < min.v)) min = { v: t, n: r.n };
    const p = num(r.rain);
    if (p != null) {
      rain = (rain ?? 0) + p;
      rainHours.push(r.n);
    }
    const w = num(r.wind);
    if (w != null && (!wind || w > wind.v)) wind = { v: w, n: r.n };
  }
  return { from: rows[0].n - 1, to: rows[rows.length - 1].n, hours: rows.map((r) => r.n), max, min, rain, rainHours, tempHours, wind };
}

/**
 * 今日を「ここまで（観測）／このあと（予報）」に分ける。Null unless the day has both observed and forecast hours.
 * hourNow（今の時、0〜23、日本時間）を渡すと、「このあと」は時計で決める：n が hourNow より後の予報の時間だけ（今の時台を含む）。
 * 過ぎた時間の予報（観測がまだ届いていない時間・観測が抜けた時間）は「このあと」に入れない（12/16 外部の点検 B03・B04、段3 中の決まり①）。
 * 最後の観測を時計の代わりにしない。まとめの雨の行（shared/claims/daySummary.ts todayRain）も同じ hourNow で「このあと」を決めている。
 * latest は最新の 10 分の観測：「ここまで」の最高・最低は、日の行・札と同じ observedExtremes（気象庁のその時点の値）から取る。
 */
export function splitToday(rows: WeatherRow[] | null, hourNow?: number, latest: Readonly<Record<string, unknown>> | null = null) {
  if (!rows?.length) return null;
  const sorted = leftHours(rows, latest).sort((a, b) => a.n - b.n);
  const seen = sorted.filter((r) => r.type !== "forecast");
  const past = part(seen);
  const ends = observedExtremes(seen, latest);
  const rain = past && sinceHour(latest, sorted[0].date, past.to, "rain");
  const windNow = rain ? num(latest?.wind) : null;
  const obs: Part | null = past && {
    ...past,
    max: ends.max ?? null,
    min: ends.min ?? null,
    ...(ends.upToAt ? { tempUpTo: ends.upToAt } : {}),
    // 雨は正時のあとの 10 分ごとの量も足し、風は最新の 10 分の値も比べに入れる（範囲は「0:00〜14:20」）。
    ...(rain && past.rain != null ? { rain: past.rain + rain.v, rainUpTo: rain.at, ...(windNow != null && (!past.wind || windNow > past.wind.v) ? { wind: { v: windNow, n: past.to, at: rain.at } } : {}) } : {}),
  };
  const fc = part(sorted.filter((r) => r.type === "forecast" && (hourNow == null || r.n > hourNow)));
  if (!obs || !fc) return null;
  const pick = (a: Part["max"], b: Part["max"], hi: boolean) => (!a ? b : !b ? a : (hi ? a.v >= b.v : a.v <= b.v) ? a : b);
  return { rows: sorted, obs, fc, now: hourNow ?? null, max: pick(obs.max, fc.max, true), min: pick(obs.min, fc.min, false) };
}

/** 「このあと」の最初の時刻（n）：時計が渡されていれば今の時の次、無ければ観測の最後の次。 */
const restStart = (s: { obs: Part; now?: number | null }) => Math.max(s.obs.hours.length ? s.obs.hours[s.obs.hours.length - 1] : 0, s.now ?? 0) + 1;

/** 出す値：n はその時刻（日の行の値に置きかえたときは null：気象庁の日の値には時刻が無い）。 */
export type Fig = { v: number; n: number | null; at?: string };
/** 出す区切り：最高・最低は Fig。 */
export type Shown = Omit<Part, "max" | "min"> & { max: Fig | null; min: Fig | null };
export type Split = NonNullable<ReturnType<typeof splitToday>>;

/** 出す形にする（このあとの最高・最低は、残りの時間の予報の値のまま。日の値は入れない。12/16 B02）。 */
export function shownOf(s: Split): Omit<Split, "fc"> & { fc: Shown } {
  return { ...s, fc: { ...s.fc } };
}

/** このあと（観測の最後の時刻の次〜24 時）の時刻が、どれも雨の予報の値を持っているか。途中の空欄・抜けた時刻があれば false。 */
export function rainAllKnown(obs: Part, fc: Shown, now: number | null = null): boolean {
  const known = new Set(fc.rainHours ?? []);
  const start = restStart({ obs, now });
  if (start > 24) return false;
  for (let n = start; n <= 24; n++) if (!known.has(n)) return false;
  return true;
}

/**
 * 区切りの中で、雨の値がそろった時間の数と、あるはずの時間の数（12/13 試験の在り方の外の審査 T1-01）。
 * あるはずの時間は、ここまで（観測）なら 1 時〜観測の最後、このあと（予報）なら観測の最後の次〜24 時。
 * 行があって値が欠けた時間も、行そのものが抜けた時間も、そろっていない時間に数える。
 */
export function rainCoverage(s: { obs: Part; fc: Part | Shown; now?: number | null }, kind: "obs" | "fc"): { known: number; expected: number } {
  const last = s.obs.hours.length ? s.obs.hours[s.obs.hours.length - 1] : 0;
  const [first, end] = kind === "obs" ? [1, last] : [restStart(s), 24];
  const have = new Set((kind === "obs" ? s.obs : s.fc).rainHours ?? []);
  let known = 0;
  for (let n = first; n <= end; n++) if (have.has(n)) known++;
  return { known, expected: Math.max(0, end - first + 1) };
}

/** 明日の最低の予報と、下がる向きで言ってよいか（今の観測が明日の最低より高い。決め方は shared/nextMorning.ts）。まとめの気温の行と同じ。 */
export interface NextMorning {
  v: number;
  falls: boolean;
}

/** 気温の 1 行：ここまでの観測と、このあとの予報を分けて持つ（12/16 外部の点検 B02）。日の予報の最高を「このあと」に入れない。 */
export interface RestTempState {
  /** 今日ここまでの最高と、その時刻。 */
  high: Extreme | null;
  /** このあとの幅（画面の桁、小数 1 桁で同じ数になるなら hi は null。「5.0〜5.0℃」と書かない、12/25 渡辺さん）。known は、予報の気温が欠けた時刻があるときの、予報のある時間の数（そろった幅に見せない）。 */
  rest: { from: number; to: number; lo: number; hi: number | null; known: number | null } | null;
  next: NextMorning | null;
}
type Halves = { obs: Part; fc: Shown; now?: number | null };
export function restTempState(s: Halves, nextMin: number | null, nowTemp: number | null): RestTempState {
  const { max, min, from, to, tempHours } = s.fc;
  const expected = to - restStart(s) + 1;
  const known = tempHours?.length ?? expected;
  return {
    high: s.obs.max,
    rest: max && min ? { from, to, lo: min.v, hi: roundJma(max.v, digitsOf("℃")) === roundJma(min.v, digitsOf("℃")) ? null : max.v, known: known < expected ? known : null } : null,
    next: nextMin != null ? { v: nextMin, falls: nextMorningFalls(nowTemp, { v: nextMin }) } : null,
  };
}

/**
 * 雨の 1 行。amount：このあとの合計が 0.5mm 以上（atLeast：このあとの時刻が欠けていて、合計は分かっている時間の分。12/13 渡辺さん J5・J6）。
 * dry：ここまでに雨があり、このあとの時刻が全部そろって 0.5mm に届かない。1 時間でも欠けていれば null（否定の文はそろったときだけ、P10b・12/12 渡辺さん）。
 */
export type RestRainState = { kind: "amount"; mm: number; atLeast: boolean } | { kind: "dry" } | null;
export function restRainState(s: Halves): RestRainState {
  const [mm, whole] = [s.fc.rain ?? 0, rainAllKnown(s.obs, s.fc, s.now ?? null)];
  // 1 時間の雨の判定は shared/weatherThresholds.ts の正本（P4a、移すだけ）。
  if (meets(TH.hourRainLikely, mm)) return { kind: "amount", mm, atLeast: !whole };
  return whole && meets(TH.hourRainLikely, s.obs.rain ?? 0) ? { kind: "dry" } : null;
}

/** 雨の合計に添える、分かっている時間の数。そろっていれば null（1 日のまとめの雨の行と同じ）。 */
export function rainPartOf(s: { obs: Part; fc: Part | Shown; now?: number | null }, kind: "obs" | "fc"): number | null {
  const c = rainCoverage(s, kind);
  return c.known < c.expected ? c.known : null;
}
