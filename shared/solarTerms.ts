// 春分・夏至・秋分・冬至の日時（冬至と日の長さの札、12/19 外部設計レビュー ST-04・ST-07）。
// 正本は国立天文台の暦要項（公表済みの年を静的な表で持つ）。表に無い年だけ astronomy-engine の Seasons で計算する。
// 計算は 2024〜2027 年の 16 個で、暦要項と最大 1 分ずれた（2024 年の冬至 18:21 に対して 18:20:18、2027 年の秋分 15:02 に対して 15:01:18）。
// だから表のある年は計算で上書きしない。計算の日時が日本時間 0 時の前後 2 分なら、日付を決めない（date は null）。
// 冬至の定義は太陽の視黄経が 270 度になる瞬間で、冬至の日はその瞬間を含む日本時間の日（国立天文台 二十四節気）。
// 暦だけで、気象の値も演算も読まない。
import { Seasons } from "astronomy-engine";

export type TermName = "spring" | "summer" | "autumn" | "winter";
export const TERM_JA: Record<TermName, string> = { spring: "春分", summer: "夏至", autumn: "秋分", winter: "冬至" };

/**
 * 暦要項の二十四節気（中央標準時、分まで）。出どころ：国立天文台 暦要項 https://eco.mtk.nao.ac.jp/koyomi/yoko/<年>/rekiyou<年の下 2 桁>2.html
 * （2024〜2027 年は 2026-12-19 に開いて写した）。翌年の暦要項は毎年 2 月ごろに公表されるので、そのとき 1 年分を足す。
 */
export const NAOJ_TERMS: Readonly<Record<number, Readonly<Record<TermName, string>>>> = {
  2024: { spring: "2024-03-20 12:06", summer: "2024-06-21 05:51", autumn: "2024-09-22 21:44", winter: "2024-12-21 18:21" },
  2025: { spring: "2025-03-20 18:01", summer: "2025-06-21 11:42", autumn: "2025-09-23 03:19", winter: "2025-12-22 00:03" },
  2026: { spring: "2026-03-20 23:46", summer: "2026-06-21 17:25", autumn: "2026-09-23 09:05", winter: "2026-12-22 05:50" },
  2027: { spring: "2027-03-21 05:25", summer: "2027-06-21 23:11", autumn: "2027-09-23 15:02", winter: "2027-12-22 11:42" },
};

/** 計算の道具と版（ST-12：版を追えるように、主張の出どころに入れる）。package.json と同じ版。 */
export const TERM_ENGINE = "astronomy-engine@2.1.19 Seasons";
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
