// 冬至と日の長さの主張（冬至と日の長さの札、12/19 外部設計レビュー ST-01〜ST-12）。画面にはまだつながない。
// 4 つを混ぜない：暦の事実（冬至の日、shared/solarTerms の暦要項）・天文計算の事実（地点の日の出と日の入り、shared/sunTimes）・
// 比べの事実（日の長さと時刻の変化）・表示の事実（1 分に丸めた時刻と差）。
// 保証（ST-01）：冬至の日付は暦要項なら convention（暦の公表）、表に無い年の計算なら computed。日の出・日の入り・昼の長さとその差は computed。
// 入口は基準日と地点だけを受け、前後 14 日の冬至を自分で選ぶ（ST-05）。地点が無い・計算が有限でないときは主張を作らない（ST-06、別の地点で埋めない）。
// 時刻は丸める前の分（日本時間 0 時からの分）で持ち、表示の分は shared/numbers の roundJma で 0 桁に丸める（clockOf と同じ向き。ST-03・T16）。
import { addDays } from "../dates";
import { roundJma } from "../numbers";
import { type TermMoment, type TermSources, TERM_ENGINE, TERM_SOURCES, calendarDays, nearSolstice } from "../solarTerms";
import { solarTimes, stationLatLon } from "../sunTimes";
import type { ClaimGuarantee } from "./types";

/** 札を出す範囲：冬至の前後この日数（ST-10）。 */
export const SOLSTICE_CARD_DAYS = 14;
/** 図に描く範囲：冬至の前後この日数（ST-10）。 */
export const SOLSTICE_FIGURE_DAYS = 32;
/** いちばん早い日の入り・いちばん遅い日の出を探す範囲：冬至の前後この日数（ST-10）。高知では 12/5 ごろと 1/8 ごろ。 */
export const SOLSTICE_SEARCH_DAYS = 45;
/** 主張の定義の版（ST-12）。 */
export const SOLSTICE_REV = 1;

/** 1 日の日の出・日の入り（日本時間 0 時からの分、丸める前）、昼の長さ（分、丸める前の日の入り − 日の出）と、表示の分。 */
export interface SunDay {
  date: string;
  rise: number;
  set: number;
  daylight: number;
  riseShown: number;
  setShown: number;
}

/**
 * 表示の分でのいちばん（ST-03）：同じ表示の分になる日の集合を持つ。dates は日の順（続いていなくてもよい）。
 * 代表の点は firstDate。探す範囲の端の日が入れば atEdge（今季のいちばんと言わない、ST-10）。
 */
export interface DisplayExtreme {
  minute: number;
  firstDate: string;
  lastDate: string;
  dates: readonly string[];
  atEdge: boolean;
}

export type Guarantee = Extract<ClaimGuarantee, "convention" | "computed">;

export type SolsticeClaim =
  | {
      kind: "ok";
      base: string;
      station: string;
      /** 冬至の日（暦要項か計算）と、その出どころ。 */
      solstice: { date: string; at: string; source: TermMoment["source"]; ref: string; guarantee: Guarantee };
      /** 基準日 − 冬至の日（暦日、ST-05）。負なら冬至の前。 */
      days: number;
      /** 時刻と昼の長さの保証（いつも計算）。 */
      times: Guarantee;
      /** 冬至の前後 SOLSTICE_SEARCH_DAYS 日の日ごとの値（日の順）。 */
      series: readonly SunDay[];
      today: SunDay;
      solsticeDay: SunDay;
      earliestSet: DisplayExtreme;
      latestRise: DisplayExtreme;
      /** 版を追うための決まり（ST-12）。 */
      conds: { rev: number; cardDays: number; figureDays: number; searchDays: number; round: "minute:roundJma0"; engine: string };
      source: string;
    }
  | { kind: "none"; why: "outside" | "undetermined" | "failed" | "noStation" | "badValue"; says: string };

/** 表示の分（clockOf と同じ丸め）。 */
export const shownMinute = (min: number): number => roundJma(min, 0);

export function extremeOf(series: readonly SunDay[], pick: (d: SunDay) => number, want: "min" | "max"): DisplayExtreme {
  let best: number | null = null;
  let dates: string[] = [];
  for (const d of series) {
    const m = pick(d);
    if (best == null || (want === "min" ? m < best : m > best)) (best = m), (dates = [d.date]);
    else if (m === best) dates.push(d.date);
  }
  const first = series[0]!.date;
  const last = series[series.length - 1]!.date;
  return { minute: best!, firstDate: dates[0]!, lastDate: dates[dates.length - 1]!, dates, atEdge: dates.includes(first) || dates.includes(last) };
}

/** 基準日と地点から、冬至と日の長さの主張を作る。前後 14 日に冬至が無ければ none（outside）。 */
export function solsticeClaimOf(base: string, station: string, src: TermSources = TERM_SOURCES): SolsticeClaim {
  const at = stationLatLon(station);
  if (at == null) return { kind: "none", why: "noStation", says: `地点 ${station} の座標が無い（別の地点で埋めない）` };
  const near = nearSolstice(base, SOLSTICE_CARD_DAYS, src);
  if (near.kind === "outside") return { kind: "none", why: "outside", says: `前後 ${SOLSTICE_CARD_DAYS} 日に冬至が無い` };
  if (near.kind === "undetermined") return { kind: "none", why: "undetermined", says: "暦要項の無い年で、計算の冬至が 0 時の前後 2 分（日付を決めない）" };
  if (near.kind !== "found") return { kind: "none", why: "failed", says: "冬至の日時を計算できない" };
  const m = near.moment;
  const series: SunDay[] = [];
  for (let i = -SOLSTICE_SEARCH_DAYS; i <= SOLSTICE_SEARCH_DAYS; i++) {
    const date = addDays(m.date, i);
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise) return { kind: "none", why: "badValue", says: `${date} の日の出・日の入りが有限でない` };
    series.push({ date, rise, set, daylight: set - rise, riseShown: shownMinute(rise), setShown: shownMinute(set) });
  }
  const byDate = (d: string) => series.find((x) => x.date === d)!;
  return {
    kind: "ok",
    base,
    station,
    solstice: { date: m.date, at: m.at, source: m.source, ref: m.ref, guarantee: m.source === "naoj" ? "convention" : "computed" },
    days: calendarDays(m.date, base),
    times: "computed",
    series,
    today: byDate(base),
    solsticeDay: byDate(m.date),
    earliestSet: extremeOf(series, (d) => d.setShown, "min"),
    latestRise: extremeOf(series, (d) => d.riseShown, "max"),
    conds: { rev: SOLSTICE_REV, cardDays: SOLSTICE_CARD_DAYS, figureDays: SOLSTICE_FIGURE_DAYS, searchDays: SOLSTICE_SEARCH_DAYS, round: "minute:roundJma0", engine: TERM_ENGINE },
    source: `冬至＝${m.ref}、日の出・日の入り＝shared/sunTimes.ts solarTimes（${at.lat}, ${at.lon}）`,
  };
}
