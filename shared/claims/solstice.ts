// 朝と夕方の折り返しの主張（朝と夕方の折り返しの札。第 2 版の設計と統合審査 R-01〜R-11、第 1 版の外部設計レビュー ST-01〜ST-12）。画面にはまだつながない。
// 4 つを混ぜない：暦の事実（冬至の日、shared/solarTerms の暦要項）・天文計算の事実（地点の日の出と日の入り、shared/sunTimes）・
// 比べの事実（時刻と昼の長さの変化）・表示の事実（1 分に丸めた時刻と差）。
// 保証（ST-01・R-06）：冬至の日付は暦要項なら convention、表に無い年の計算なら computed。日の出・日の入り・昼の長さとその差は computed。
// 入口は基準日と地点だけを受け、前後 45 日の冬至を自分で選ぶ（ST-05）。地点が無い・計算が有限でないときは主張を作らない（ST-06）。
// 時刻は丸める前の分（日本時間 0 時からの分）と、表示の分（shared/numbers の roundJma で 0 桁。clockOf と同じ向き）を両方持つ。
// 時期の区切り（R-01〜R-03）は、ここで日付として決め、基準日がいる段（SolsticeStage）もここで 1 つに決める。言葉の層は段の名前だけを読む。
//   区切りの決まり（統合審査 6 章）：
//   - 期間の始まり：日の入りの丸める前のいちばん早い日の後で、表示の日の入りがいちばん早い分より 1 分以上遅い最初の日。
//   - 切り替えの日：冬至の後で、表示の昼の長さが冬至の日より 1 分以上長く、期間の終わりまでずっとそのままの最初の日（R-02）。
//   - 日の出がいちばん遅いころ：表示の日の出がいちばん遅い分と同じ日（最初〜最後）（R-03）。
//   - 日の出が早くなった日：その最後の日の後で、表示の日の出がいちばん遅い分より 1 分以上早い最初の日。期間の終わりはその 7 日後（含む）。
import { addDays } from "../dates";
import { clockOf } from "../dayParts";
import { roundJma } from "../numbers";
import { type TermMoment, type TermSources, TERM_ENGINE, TERM_SOURCES, calendarDays, nearSolstice } from "../solarTerms";
import { solarTimes, stationLatLon } from "../sunTimes";
import type { ClaimGuarantee } from "./types";

/** いちばん早い日の入り・いちばん遅い日の出を探す範囲：冬至の前後この日数（ST-10）。 */
export const SOLSTICE_SEARCH_DAYS = 45;
/** 日の出が表示で早くなってから札を出し続ける日数（終わりの日を含む）。 */
export const BOTH_LONGER_DAYS = 7;
/** 図に描く範囲の始まり：日の入りの折り返しのこの日数前。 */
export const FIGURE_LEAD_DAYS = 7;
/** 主張の定義の版（ST-12：区切りの決め方を変えたら上げる）。 */
export const SOLSTICE_REV = 2;

/** 1 日の日の出・日の入り（丸める前の分と表示の分）と昼の長さ（丸める前の分、表示の分）。 */
export interface SunDay {
  date: string;
  rise: number;
  set: number;
  daylight: number;
  riseShown: number;
  setShown: number;
  daylightShown: number;
}

/**
 * 表示の分でのいちばん（ST-03）：同じ表示の分になる日の集合。dates は日の順（続いていなくてもよい）。
 * 探す範囲の端の日が入れば atEdge（今季のいちばんと言わない、ST-10）。
 */
export interface DisplayExtreme {
  minute: number;
  firstDate: string;
  lastDate: string;
  dates: readonly string[];
  atEdge: boolean;
}

/** 折り返し：丸める前のいちばんの日（言葉は「ごろ」を付ける）と、表示の分のいちばん。 */
export interface Turn {
  date: string;
  shown: DisplayExtreme;
}

/** 朝・夕方・昼ぜんたいの明るい時間の変わり方（分、表示の時刻の差。朝＋夕方＝昼ぜんたい）。正は延びた、負は減った。 */
export interface Split {
  from: string;
  morning: number;
  evening: number;
  day: number;
}

export type Guarantee = Extract<ClaimGuarantee, "convention" | "computed">;

export interface SolsticeMarks {
  /** 期間の始まりと終わり（どちらも含む）。 */
  from: string;
  to: string;
  /** 冬至の後で、表示の昼が冬至の日より 1 分以上長いままになる最初の日（R-02）。無ければ null。 */
  switchDay: string | null;
  /** 表示の日の出がいちばん遅い分の日の最初と最後（R-03）。 */
  riseFlatFrom: string;
  riseFlatTo: string;
  /** 表示の日の出が、いちばん遅い分より 1 分以上早くなった最初の日。 */
  riseDown: string;
  /** 図に描く範囲（どちらも含む）。探す範囲 ⊇ 図 ⊇ 期間（R-08）。 */
  figureFrom: string;
  figureTo: string;
}

/**
 * 基準日がいる段。主文 6 つはこの名前だけで分かれるので、作りで排他になる（R-01：sayOneOf の順に頼らない）。
 *   before … 冬至の前で、日の出がまだ遅くなる　day … 冬至の日で、日の出がまだ遅くなる
 *   afterEarly … 冬至の後で、切り替えの日より前　afterLonger … 切り替えの日から後（表示の昼が冬至の日より 1 分以上長いまま、R-02）
 *   riseFlat … 表示の日の出がいちばん遅い分の間（R-03）　bothLonger … 表示の日の出が 1 分以上早くなった日から
 */
export type SolsticeStage = "before" | "day" | "afterEarly" | "afterLonger" | "riseFlat" | "bothLonger";
/** 分けを数える起点：日の入りの折り返し・冬至・日の出の折り返し。 */
export type SolsticeOrigin = "setTurn" | "solstice" | "riseTurn";
/** 段ごとの起点（読み物の入口の札は、どれも日の入りの折り返しから数える）。 */
export const STAGE_ORIGIN: Readonly<Record<SolsticeStage, SolsticeOrigin>> = { before: "setTurn", day: "setTurn", afterEarly: "setTurn", afterLonger: "solstice", riseFlat: "solstice", bothLonger: "riseTurn" };

/** 時刻と長さの変わった向き（表示の分）。 */
export type SunWay = "same" | "later" | "earlier" | "longer" | "shorter";
/** 分けの 1 つ：大きさ（分）と向き。light は明るい時間が延びたか（日の出は早いほど延びる）。 */
export interface SunShift {
  min: number;
  way: SunWay;
  light: "none" | "up" | "down";
}
/** 起点から今日までの分けの、向きと大きさ。moved は、日の出か日の入りの時刻が動いたか。 */
export interface SunShifts {
  origin: SolsticeOrigin;
  from: string;
  moved: boolean;
  morning: SunShift;
  evening: SunShift;
  day: SunShift;
}
/** 言葉と図が読む、基準日の状態。 */
export interface SolsticeNow {
  stage: SolsticeStage;
  /** 冬至の日までか、冬至の日からの日数（向きは段が言う）。 */
  away: number;
  shifts: SunShifts;
}

type SolsticeOk = Extract<SolsticeClaim, { kind: "ok" }>;
export type SolsticeClaim =
  | {
      kind: "ok";
      base: string;
      station: string;
      /** 冬至の日（暦要項か計算）と、その出どころ（R-06）。 */
      solstice: { date: string; at: string; source: TermMoment["source"]; ref: string; guarantee: Guarantee };
      /** 基準日 − 冬至の日（暦日、ST-05）。負なら冬至の前。 */
      days: number;
      /** 時刻と昼の長さの保証と出どころ（いつも計算）。 */
      times: Guarantee;
      timesRef: string;
      /** 冬至の前後 SOLSTICE_SEARCH_DAYS 日の日ごとの値（日の順）。 */
      series: readonly SunDay[];
      today: SunDay;
      yesterday: SunDay;
      solsticeDay: SunDay;
      setTurn: Turn;
      riseTurn: Turn;
      marks: SolsticeMarks;
      /** 起点ごとの分け：日の入りの折り返し・冬至・日の出の折り返しから今日まで。 */
      split: { fromSetTurn: Split; fromSolstice: Split; fromRiseTurn: Split };
      /** 基準日の段と分けの向き。どの段にも入らなければ null（言わない）。 */
      now: SolsticeNow | null;
      /** 折り返しの日の見せる時刻と、日の出が見せる分でいちばん遅いままの間（1 日だけなら null）。 */
      turns: { set: string; rise: string; riseFlat: { from: string; to: string } | null };
      /** 版を追うための決まり（ST-12）。 */
      conds: { rev: number; searchDays: number; bothLongerDays: number; figureLeadDays: number; round: "minute:roundJma0"; engine: string };
      source: string;
    }
  | { kind: "none"; why: "outside" | "undetermined" | "failed" | "noStation" | "badValue" | "edge"; says: string };

/** 表示の分（clockOf と同じ丸め）。 */
export const shownMinute = (min: number): number => roundJma(min, 0);

/** 表示の分のいちばん（同じ分の日を全部持つ）。 */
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

/** 丸める前のいちばんの日（同じ値なら最初の日）。 */
function rawTurn(series: readonly SunDay[], pick: (d: SunDay) => number, want: "min" | "max"): string {
  let best = series[0]!;
  for (const d of series) if (want === "min" ? pick(d) < pick(best) : pick(d) > pick(best)) best = d;
  return best.date;
}

/** 起点から今日までの分け（表示の時刻の差）。 */
export function splitOf(from: SunDay, today: SunDay): Split {
  const morning = from.riseShown - today.riseShown;
  const evening = today.setShown - from.setShown;
  return { from: from.date, morning, evening, day: morning + evening };
}

const shiftOf = (v: number, more: SunWay, less: SunWay): SunShift => (v === 0 ? { min: 0, way: "same", light: "none" } : v > 0 ? { min: v, way: more, light: "up" } : { min: -v, way: less, light: "down" });
/** 分け（明るい時間の増減）を、時刻の向きと大きさにする（12/21 読み物の 2 回目のレビュー Q02：札と記事で向きをそろえる）。 */
export const shiftsOf = (origin: SolsticeOrigin, s: Split): SunShifts => ({
  origin,
  from: s.from,
  moved: s.morning !== 0 || s.evening !== 0,
  morning: shiftOf(s.morning, "earlier", "later"),
  evening: shiftOf(s.evening, "later", "earlier"),
  day: shiftOf(s.day, "longer", "shorter"),
});

/** 段を決める材料。 */
export type StageInput = Pick<SolsticeOk, "base" | "marks"> & { solstice: { date: string }; today: Pick<SunDay, "daylight">; yesterday: Pick<SunDay, "daylight"> };
/** 基準日がいる段。期間の外と、どの段にも入らない日（冬至の前なのに昼が延びた、など）は null。 */
export function stageOf({ base, solstice, marks: m, today, yesterday }: StageInput): SolsticeStage | null {
  if (base < m.from || base > m.to) return null;
  // 表示の日の出がまだ遅くなる間（R-03：止まっている間に「まだ遅くなります」と言わない）。
  const riseLater = base < m.riseFlatFrom;
  if (base < solstice.date) return riseLater && today.daylight < yesterday.daylight ? "before" : null; // 昼の向きは丸める前（判断 4）
  if (base === solstice.date) return riseLater ? "day" : null;
  if (riseLater) return m.switchDay != null && base >= m.switchDay ? "afterLonger" : "afterEarly";
  if (base <= m.riseFlatTo) return "riseFlat";
  return base >= m.riseDown ? "bothLonger" : null;
}
/** 基準日の状態。 */
export function solsticeNowOf(i: StageInput & Pick<SolsticeOk, "days" | "split">): SolsticeNow | null {
  const stage = stageOf(i);
  if (stage == null) return null;
  const origin = STAGE_ORIGIN[stage];
  const split = { setTurn: i.split.fromSetTurn, solstice: i.split.fromSolstice, riseTurn: i.split.fromRiseTurn }[origin];
  return { stage, away: Math.abs(i.days), shifts: shiftsOf(origin, split) };
}

/** 基準日と地点から、朝と夕方の折り返しの主張を作る。期間の外なら none（outside）。 */
export function solsticeClaimOf(base: string, station: string, src: TermSources = TERM_SOURCES): SolsticeClaim {
  const at = stationLatLon(station);
  if (at == null) return { kind: "none", why: "noStation", says: `地点 ${station} の座標が無い（別の地点で埋めない）` };
  const near = nearSolstice(base, SOLSTICE_SEARCH_DAYS, src);
  if (near.kind === "outside") return { kind: "none", why: "outside", says: `前後 ${SOLSTICE_SEARCH_DAYS} 日に冬至が無い` };
  if (near.kind === "undetermined") return { kind: "none", why: "undetermined", says: "暦要項の無い年で、計算の冬至が 0 時の前後 2 分（日付を決めない）" };
  if (near.kind !== "found") return { kind: "none", why: "failed", says: "冬至の日時を計算できない" };
  const m = near.moment;
  const series: SunDay[] = [];
  for (let i = -SOLSTICE_SEARCH_DAYS; i <= SOLSTICE_SEARCH_DAYS; i++) {
    const date = addDays(m.date, i);
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise) return { kind: "none", why: "badValue", says: `${date} の日の出・日の入りが有限でない` };
    const riseShown = shownMinute(rise);
    const setShown = shownMinute(set);
    series.push({ date, rise, set, daylight: set - rise, riseShown, setShown, daylightShown: setShown - riseShown });
  }
  const byDate = (d: string) => series.find((x) => x.date === d);
  const setTurn: Turn = { date: rawTurn(series, (d) => d.set, "min"), shown: extremeOf(series, (d) => d.setShown, "min") };
  const riseTurn: Turn = { date: rawTurn(series, (d) => d.rise, "max"), shown: extremeOf(series, (d) => d.riseShown, "max") };
  if (setTurn.shown.atEdge || riseTurn.shown.atEdge) return { kind: "none", why: "edge", says: "折り返しが探す範囲の端にある（今季のいちばんと言えない）" };
  const sol = byDate(m.date)!;
  const from = series.find((d) => d.date > setTurn.date && d.setShown - setTurn.shown.minute >= 1)?.date;
  const riseDown = series.find((d) => d.date > riseTurn.shown.lastDate && riseTurn.shown.minute - d.riseShown >= 1)?.date;
  if (from == null || riseDown == null) return { kind: "none", why: "edge", says: "期間の始まりか終わりが探す範囲の外" };
  const to = addDays(riseDown, BOTH_LONGER_DAYS);
  const figureFrom = addDays(setTurn.date, -FIGURE_LEAD_DAYS);
  if (!byDate(to) || !byDate(figureFrom)) return { kind: "none", why: "edge", says: "期間か図の範囲が探す範囲の外" };
  // 切り替えの日（R-02）：冬至の後で、そこから期間の終わりまでずっと表示の昼が冬至の日より 1 分以上長い最初の日。後ろからたどる。
  let switchDay: string | null = null;
  for (let i = series.length - 1; i >= 0; i--) {
    const d = series[i]!;
    if (d.date > to) continue;
    if (d.date <= sol.date || d.daylightShown - sol.daylightShown < 1) break;
    switchDay = d.date;
  }
  if (base < from || base > to) return { kind: "none", why: "outside", says: `期間（${from}〜${to}）の外` };
  const today = byDate(base)!;
  const yesterday = byDate(addDays(base, -1))!;
  const days = calendarDays(m.date, base);
  const marks: SolsticeMarks = { from, to, switchDay, riseFlatFrom: riseTurn.shown.firstDate, riseFlatTo: riseTurn.shown.lastDate, riseDown, figureFrom, figureTo: to };
  const split = { fromSetTurn: splitOf(byDate(setTurn.date)!, today), fromSolstice: splitOf(sol, today), fromRiseTurn: splitOf(byDate(riseTurn.date)!, today) };
  return {
    kind: "ok",
    base,
    station,
    solstice: { date: m.date, at: m.at, source: m.source, ref: m.ref, guarantee: m.source === "naoj" ? "convention" : "computed" },
    days,
    times: "computed",
    timesRef: `shared/sunTimes.ts solarTimes（${at.lat}, ${at.lon}）`,
    series,
    today,
    yesterday,
    solsticeDay: sol,
    setTurn,
    riseTurn,
    marks,
    split,
    now: solsticeNowOf({ base, solstice: sol, marks, today, yesterday, days, split }),
    turns: { set: clockOf(setTurn.shown.minute), rise: clockOf(riseTurn.shown.minute), riseFlat: marks.riseFlatFrom < marks.riseFlatTo ? { from: marks.riseFlatFrom, to: marks.riseFlatTo } : null },
    conds: { rev: SOLSTICE_REV, searchDays: SOLSTICE_SEARCH_DAYS, bothLongerDays: BOTH_LONGER_DAYS, figureLeadDays: FIGURE_LEAD_DAYS, round: "minute:roundJma0", engine: TERM_ENGINE },
    source: `冬至＝${m.ref}、日の出・日の入り＝shared/sunTimes.ts solarTimes（${at.lat}, ${at.lon}）`,
  };
}
