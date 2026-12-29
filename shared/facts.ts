// 状態の層へ渡す事実の、小さな型。状態を作る関数が受け取ってよいのは、取得した値の型と、ここにある物だけ（test/layers の state.facts）。
// 線の値・真偽・状態の名前は、事実ではないのでここに足さない：線は状態の層の側が持つ。

// 日・地点・時刻は、ただの文字や数と区別できる型にする（2026-12-24 再レビュー 必須 3）。線の値（3 など）や状態の名前（"cold" など）は、
// 型が合わず、作る関数も通らない。型の言い切り（as Clock など）は test/layers の exit.keys が断る。
import stations from "./stations.json";
import type { WeatherRow } from "./types";

declare const FACT: unique symbol;
/** 日本時間の日（YYYY-MM-DD）。作るのは dayOf。 */
export type Day = string & { readonly [FACT]: "day" };
/** 観測地点の番号（shared/stations.json の blockNo）。作るのは stationIdOf。 */
export type StationId = string & { readonly [FACT]: "station" };
/** 時刻（1970 年からのミリ秒）。作るのは clockOf。今の時刻は呼ぶ側から渡す。 */
export type Clock = number & { readonly [FACT]: "clock" };

const STATIONS: ReadonlySet<string> = new Set((stations as { blockNo: string }[]).map((s) => s.blockNo));
/** 時刻として読む範囲（2000 年から 2100 年まで）。 */
const CLOCK_RANGE = [Date.UTC(2000, 0, 1), Date.UTC(2100, 0, 1)] as const;

export function dayOf(text: string): Day {
  const t = Date.parse(`${text}T00:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== text) throw new RangeError("日付ではない");
  return text as Day;
}
/** 地点の表に無い番号は null。 */
export const stationIdOf = (blockNo: string | null | undefined): StationId | null => (blockNo != null && STATIONS.has(blockNo) ? (blockNo as StationId) : null);
export function clockOf(ms: number): Clock {
  if (!(ms >= CLOCK_RANGE[0] && ms < CLOCK_RANGE[1])) throw new RangeError("時刻ではない");
  return ms as Clock;
}

/** 観測の行。予報かもしれない行（WeatherRow）は、このままでは渡せない。作るのは observedRows。 */
export type ObservedRow = WeatherRow & { type: "actual" };
/** 観測の行だけを残す（予報の行を落とす）。 */
export const observedRows = (rows: readonly WeatherRow[]): ObservedRow[] => rows.filter((r): r is ObservedRow => r.type !== "forecast");

/** 今日ここまでの観測の最高。まだ無ければ null。 */
export interface SoFarMax {
  soFar: number | null;
}
/** 1 日の観測の行（worker/src/dailyRecent.ts の表の 1 行）。observed_to は、速報の行に入っているいちばん新しい観測の時刻（気象庁の表の行は null）。 */
export interface SeenDay {
  row: WeatherRow;
  observed_to: Clock | null;
}
/** 1 日の 10 分ごとの気温（worker/src/dailyRecent.ts の表の速報の行）。temps は 0:10 から 24:00 までの 144 個（欠けは null）。
 *  max・min は、締めの記録にある日の最高・最低と、出た時刻（"HH:MM"。時刻だけ無ければ null）。締めの前は null。 */
export interface TenDay {
  date: string;
  temps: readonly (number | null)[];
  max: { v: number; at: string | null } | null;
  min: { v: number; at: string | null } | null;
}
/** 過ぎた日 1 日の値（1978 年からの日ごとの記録の表と、今月までの日の行から）。欠測・資料不足・まだ締まっていない値は null。from は気象庁の表（table）か、速報（quick）か。 */
export interface PastDay {
  date: string;
  max: number | null;
  min: number | null;
  rain: number | null;
  /** 日照時間（時間）。 */
  sun: number | null;
  /** 露点の一日の平均（℃。shared/computedItems.ts の dew.day）。入れるのは昨日だけで、朝 6 時から気象庁の頁を読んだあと。まだの日・欠けのある日・ほかの日には欄が無い。 */
  dew?: number;
  from: "table" | "quick";
}
/** 人が選んだ比べ方（前年の同じ日付・前年の同じ曜日・1日前・1週前・1週後・日付を選ぶ）。 */
export type CompareMode = "sameDate" | "sameWeekday" | "yesterday" | "lastWeek" | "nextWeek" | "custom";
/** 選んだ比べ方と、その比べ方での今日の相手の日（無ければ null）。 */
export interface ChosenCompare {
  mode: CompareMode;
  partnerOfToday: Day | null;
}
/** 比べる 2 日の行。日が無い・記録が無い・取れないときは null。 */
export interface DayPair {
  row: WeatherRow | null;
  partnerRow: WeatherRow | null;
}
/** 片側の日の読み込みの結果（読めた・まだ・取れなかった・持っている範囲の外）。 */
export type DayState = "ready" | "empty" | "error" | "outside";
/** 取りに行った 1 日の行と、その結果。読めたのに行が無いのは、記録が無い日。 */
export interface FetchedDay {
  row: WeatherRow | null;
  state: DayState;
}
/** 待っている台風の知らせの 1 行（本番の表 typhoon_notify_found）。number は台風の番号（2632 など）。 */
export interface TyphoonWaiting {
  number: string;
  kind: string;
  found_at: Clock;
  detail: string;
}
