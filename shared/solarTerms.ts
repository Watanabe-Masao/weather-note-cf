// 二十四節気の日時（暦の季節の正本 shared/koyomiSeason.ts と、冬至と日の長さの札、12/19 外部設計レビュー ST-04・ST-07）。
// 正本は国立天文台の暦要項（公表済みの年を静的な表で持つ）。表に無い年だけ astronomy-engine の Seasons で計算する。
// 計算は 2024〜2027 年の 16 個で、暦要項と最大 1 分ずれた（2024 年の冬至 18:21 に対して 18:20:18、2027 年の秋分 15:02 に対して 15:01:18）。
// だから表のある年は計算で上書きしない。計算の日時が日本時間 0 時の前後 2 分なら、日付を決めない（date は null）。
// 冬至の定義は太陽の視黄経が 270 度になる瞬間で、冬至の日はその瞬間を含む日本時間の日（国立天文台 二十四節気）。
// 暦だけで、気象の値も演算も読まない。
import { MakeTime, SearchSunLongitude, Seasons } from "astronomy-engine";

export type TermName = "spring" | "summer" | "autumn" | "winter";
export const TERM_JA: Record<TermName, string> = { spring: "春分", summer: "夏至", autumn: "秋分", winter: "冬至" };

/** 二十四節気の名前（暦要項の表の並び＝1 月の小寒から）。lon は太陽の視黄経（度）。 */
export const SOLAR_TERMS = [
  { id: "shokan", ja: "小寒", lon: 285 }, { id: "daikan", ja: "大寒", lon: 300 },
  { id: "risshun", ja: "立春", lon: 315 }, { id: "usui", ja: "雨水", lon: 330 },
  { id: "keichitsu", ja: "啓蟄", lon: 345 }, { id: "shunbun", ja: "春分", lon: 0 },
  { id: "seimei", ja: "清明", lon: 15 }, { id: "kokuu", ja: "穀雨", lon: 30 },
  { id: "rikka", ja: "立夏", lon: 45 }, { id: "shoman", ja: "小満", lon: 60 },
  { id: "boshu", ja: "芒種", lon: 75 }, { id: "geshi", ja: "夏至", lon: 90 },
  { id: "shousho", ja: "小暑", lon: 105 }, { id: "taisho", ja: "大暑", lon: 120 },
  { id: "risshu", ja: "立秋", lon: 135 }, { id: "shosho", ja: "処暑", lon: 150 },
  { id: "hakuro", ja: "白露", lon: 165 }, { id: "shubun", ja: "秋分", lon: 180 },
  { id: "kanro", ja: "寒露", lon: 195 }, { id: "soko", ja: "霜降", lon: 210 },
  { id: "rittou", ja: "立冬", lon: 225 }, { id: "shosetsu", ja: "小雪", lon: 240 },
  { id: "taisetsu", ja: "大雪", lon: 255 }, { id: "toji", ja: "冬至", lon: 270 },
] as const;
export type SolarTermId = (typeof SOLAR_TERMS)[number]["id"];

/**
 * 暦要項の二十四節気（中央標準時、分まで。並びは SOLAR_TERMS と同じ）。出どころ：国立天文台 暦要項
 * https://eco.mtk.nao.ac.jp/koyomi/yoko/<年>/rekiyou<年の下 2 桁>2.html（2024〜2027 年は 2026-12-19 に開いて写した）。
 * 翌年の暦要項は毎年 2 月ごろに公表されるので、そのとき 1 年分を足す。写し違いは試験が計算と 2 分以内かで見張る。
 */
export const NAOJ_SOLAR_TERMS: Readonly<Record<number, readonly string[]>> = {
  2024: ["01-06 05:49", "01-20 23:07", "02-04 17:27", "02-19 13:13", "03-05 11:23", "03-20 12:06", "04-04 16:02", "04-19 23:00",
    "05-05 09:10", "05-20 22:00", "06-05 13:10", "06-21 05:51", "07-06 23:20", "07-22 16:44", "08-07 09:09", "08-22 23:55",
    "09-07 12:11", "09-22 21:44", "10-08 04:00", "10-23 07:15", "11-07 07:20", "11-22 04:56", "12-07 00:17", "12-21 18:21"],
  2025: ["01-05 11:33", "01-20 05:00", "02-03 23:10", "02-18 19:07", "03-05 17:07", "03-20 18:01", "04-04 21:49", "04-20 04:56",
    "05-05 14:57", "05-21 03:55", "06-05 18:57", "06-21 11:42", "07-07 05:05", "07-22 22:29", "08-07 14:52", "08-23 05:34",
    "09-07 17:52", "09-23 03:19", "10-08 09:41", "10-23 12:51", "11-07 13:04", "11-22 10:36", "12-07 06:05", "12-22 00:03"],
  2026: ["01-05 17:23", "01-20 10:45", "02-04 05:02", "02-19 00:52", "03-05 22:59", "03-20 23:46", "04-05 03:40", "04-20 10:39",
    "05-05 20:49", "05-21 09:37", "06-06 00:48", "06-21 17:25", "07-07 10:57", "07-23 04:13", "08-07 20:43", "08-23 11:19",
    "09-07 23:41", "09-23 09:05", "10-08 15:29", "10-23 18:38", "11-07 18:52", "11-22 16:23", "12-07 11:53", "12-22 05:50"],
  2027: ["01-05 23:10", "01-20 16:30", "02-04 10:46", "02-19 06:33", "03-06 04:40", "03-21 05:25", "04-05 09:17", "04-20 16:18",
    "05-06 02:25", "05-21 15:18", "06-06 06:26", "06-21 23:11", "07-07 16:37", "07-23 10:05", "08-08 02:27", "08-23 17:14",
    "09-08 05:28", "09-23 15:02", "10-08 21:17", "10-24 00:33", "11-08 00:39", "11-22 22:16", "12-07 17:38", "12-22 11:42"],
};

const TERM_INDEX: Record<TermName, number> = { spring: 5, summer: 11, autumn: 17, winter: 23 };
/** 春分・夏至・秋分・冬至だけの表（冬至の札が読む形）。NAOJ_SOLAR_TERMS から作る（正本は 1 つ）。 */
export const NAOJ_TERMS: Readonly<Record<number, Readonly<Record<TermName, string>>>> = Object.fromEntries(
  Object.entries(NAOJ_SOLAR_TERMS).map(([y, row]) => [
    +y,
    Object.fromEntries((Object.keys(TERM_INDEX) as TermName[]).map((t) => [t, `${y}-${row[TERM_INDEX[t]]}`])) as Record<TermName, string>,
  ]),
);

/** 計算の道具と版（ST-12：版を追えるように、主張の出どころに入れる）。package.json と同じ版。 */
export const TERM_ENGINE = "astronomy-engine@2.1.19 Seasons";
/** 二十四節気の計算の道具と版。 */
export const SOLAR_TERM_ENGINE = "astronomy-engine@2.1.19 SearchSunLongitude";
/** 計算の日時が日本時間 0 時のこの分数より近ければ、日付を決めない（暦要項との差は 2024〜2027 年で最大 1 分）。 */
export const MIDNIGHT_MARGIN_MIN = 2;

export type TermMoment =
  | { term: TermName; year: number; source: "naoj"; date: string; at: string; ref: string }
  | { term: TermName; year: number; source: "computed"; date: string | null; at: string; ref: string };

const JST = 9 * 3_600_000;
/** ms を日本時間の "YYYY-MM-DD HH:MM:SS"。 */
const jstText = (ms: number) => new Date(ms + JST).toISOString().slice(0, 19).replace("T", " ");

/** astronomy-engine で計算した瞬間（ms）。年が範囲の外なら null。 */
export function computedTermMs(year: number, term: TermName): number | null {
  if (!Number.isInteger(year) || year < 1700 || year > 2200) return null;
  const s = Seasons(year);
  const t = { spring: s.mar_equinox, summer: s.jun_solstice, autumn: s.sep_equinox, winter: s.dec_solstice }[term];
  const ms = t.date.getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** 表と計算の差し替え口（試験で、表の無い年・0 時の近く・計算の失敗を作るため）。 */
export interface TermSources {
  table: Readonly<Record<number, Readonly<Record<TermName, string>>>>;
  compute: (year: number, term: TermName) => number | null;
}
export const TERM_SOURCES: TermSources = { table: NAOJ_TERMS, compute: computedTermMs };

/** その年の節気の日と時刻。表のある年は暦要項、無い年は計算（0 時の前後 2 分なら date は null）。計算できなければ null。 */
export function termOf(year: number, term: TermName, src: TermSources = TERM_SOURCES): TermMoment | null {
  const row = src.table[year];
  if (row) {
    const v = row[term];
    return { term, year, source: "naoj", date: v.slice(0, 10), at: v.slice(11), ref: `国立天文台 暦要項 ${year} 年` };
  }
  const ms = src.compute(year, term);
  if (ms == null || !Number.isFinite(ms)) return null;
  const text = jstText(ms);
  const sec = (+text.slice(11, 13) * 60 + +text.slice(14, 16)) * 60 + +text.slice(17, 19);
  const nearMidnight = sec < MIDNIGHT_MARGIN_MIN * 60 || sec > 86_400 - MIDNIGHT_MARGIN_MIN * 60;
  return { term, year, source: "computed", date: nearMidnight ? null : text.slice(0, 10), at: text.slice(11, 16), ref: TERM_ENGINE };
}

/** 日本時間の暦日の差（b − a、日）。時刻のミリ秒の差ではなく、日付の文字から数える（ST-05）。 */
export function calendarDays(a: string, b: string): number {
  const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return (d(b) - d(a)) / 86_400_000;
}

/**
 * 基準日の前後 within 日に入る冬至（ST-05：呼ぶ側が年を選ばない）。1 月の初めは前の年の冬至を見る。
 * 前後に無ければ outside、日付を決められない年なら undetermined、計算できなければ failed。
 */
export function nearSolstice(base: string, within: number, src: TermSources = TERM_SOURCES):
  | { kind: "found"; moment: TermMoment & { date: string }; days: number }
  | { kind: "outside" | "undetermined" | "failed" } {
  const y = +base.slice(0, 4);
  let undetermined = false;
  for (const year of [y - 1, y, y + 1]) {
    const m = termOf(year, "winter", src);
    if (m == null) return { kind: "failed" };
    if (m.date == null) {
      // 日付を決められない年：その年の 12 月 21〜23 日が前後に入るなら、言わない。
      if (Math.abs(calendarDays(`${year}-12-22`, base)) <= within + 1) undetermined = true;
      continue;
    }
    const days = calendarDays(m.date, base);
    if (Math.abs(days) <= within) return { kind: "found", moment: m as TermMoment & { date: string }, days };
  }
  return { kind: undetermined ? "undetermined" : "outside" };
}

/** 二十四節気の 1 つの瞬間。date は日本時間の日（計算で 0 時の前後 2 分なら null）。 */
export type SolarTermMoment = {
  id: SolarTermId; ja: string; year: number; source: "naoj" | "computed"; date: string | null; at: string; ref: string;
  /** 計算の日時の日本時間の日（date が null でも入る。並べるためだけに使い、日付として言わない）。 */
  approx: string;
};

const termIndexOf = (id: SolarTermId) => SOLAR_TERMS.findIndex((t) => t.id === id);

/** astronomy-engine で計算したその年の節気の瞬間（ms）。年が範囲の外なら null。 */
export function computedSolarTermMs(year: number, id: SolarTermId): number | null {
  const i = termIndexOf(id);
  if (i < 0 || !Number.isInteger(year) || year < 1700 || year > 2200) return null;
  // 見当の日（小寒が 1 月 5 日ごろ、15 度で約 15.2 日）の 10 日前から 20 日の間で探す（長い幅で探すと次の年の同じ節気を返すことがある）。
  const guessDay = 4 + i * (365.2422 / 24) - 10;
  const start = MakeTime(new Date(Date.UTC(year, 0, 1) - JST + guessDay * 86_400_000));
  const t = SearchSunLongitude(SOLAR_TERMS[i].lon, start, 20);
  const ms = t?.date.getTime();
  return ms != null && Number.isFinite(ms) ? ms : null;
}

/** 二十四節気の表と計算の差し替え口（試験で、表の無い年・0 時の近く・計算の失敗を作るため）。 */
export interface SolarTermSources {
  table: Readonly<Record<number, readonly string[]>>;
  compute: (year: number, id: SolarTermId) => number | null;
}
export const SOLAR_TERM_SOURCES: SolarTermSources = { table: NAOJ_SOLAR_TERMS, compute: computedSolarTermMs };

/** その年の節気の日と時刻。表のある年は暦要項、無い年は計算（0 時の前後 2 分なら date は null）。計算できなければ null。 */
export function solarTermOf(year: number, id: SolarTermId, src: SolarTermSources = SOLAR_TERM_SOURCES): SolarTermMoment | null {
  const i = termIndexOf(id);
  if (i < 0) return null;
  const ja = SOLAR_TERMS[i].ja;
  const row = src.table[year];
  if (row && row[i]) {
    const v = row[i];
    const d = `${year}-${v.slice(0, 5)}`;
    return { id, ja, year, source: "naoj", date: d, at: v.slice(6), ref: `国立天文台 暦要項 ${year} 年`, approx: d };
  }
  const ms = src.compute(year, id);
  if (ms == null || !Number.isFinite(ms)) return null;
  const text = jstText(ms);
  if (+text.slice(0, 4) !== year) return null;
  const sec = (+text.slice(11, 13) * 60 + +text.slice(14, 16)) * 60 + +text.slice(17, 19);
  const nearMidnight = sec < MIDNIGHT_MARGIN_MIN * 60 || sec > 86_400 - MIDNIGHT_MARGIN_MIN * 60;
  return { id, ja, year, source: "computed", date: nearMidnight ? null : text.slice(0, 10), at: text.slice(11, 16), ref: SOLAR_TERM_ENGINE, approx: text.slice(0, 10) };
}

/** その日が節気の日なら、その節気（日付を決められない年の節気は返さない）。 */
export function solarTermOn(date: string, src: SolarTermSources = SOLAR_TERM_SOURCES): SolarTermMoment | null {
  const y = +date.slice(0, 4);
  for (const t of SOLAR_TERMS) {
    const m = solarTermOf(y, t.id, src);
    if (m?.date === date) return m;
  }
  return null;
}
