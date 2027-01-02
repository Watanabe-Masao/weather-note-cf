// 読みものの本文が言う「節気の日時」の取り出し口（8 話に共通）。
// 日時は字で書かず、暦のデータ（shared/solarTerms.ts＝国立天文台の暦要項の写し。無い年は計算）から読む。出典の名前と URL も年から作る。
// どの年を見せるかは、読む日から決める（readingYearOf）：その節気をはさむ 1 年（冬至なら 7 月〜翌年 6 月）の年。
// 暦要項がアプリの表にまだ無い年は、黙って別の年に替えない：計算の値を「計算では」と断って見せる（kind: "computed"）。
// 計算でも日を決められない年（0 時の前後 2 分・計算の失敗）は、日時の文を出さない（kind: "none"）。読みものは読める。
// 年をそろえない物（複数の年の計算の範囲・平年値）は、ここを通さない。
import { jstToday } from "../../shared/dates";
import { SOLAR_TERMS, SOLAR_TERM_SOURCES, solarTermOf, type SolarTermId, type SolarTermSources } from "../../shared/solarTerms";

/**
 * 話ごとの、1 年の区切りの月（この月の 1 日から、次の年のその月の前の日までが、同じ年の節気を見せる期間）。
 * 冬至（12 月 22 日ごろ）は 7 月：7 月〜12 月はその年、1 月〜6 月は前の年の冬至（いま過ごしている冬・いちばん近い冬）。
 */
export const READING_YEAR_STARTS: Readonly<Partial<Record<SolarTermId, number>>> = { toji: 7 };

/** 読む日（日本時間の "YYYY-MM-DD"）から、見せる節気の年。 */
export function readingYearOf(id: SolarTermId, today: string): number {
  const start = READING_YEAR_STARTS[id];
  if (start == null) throw new Error(`読みもの：${id} の 1 年の区切りの月が決まっていない（READING_YEAR_STARTS に足す）`);
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  // 節気のある月（表の順：小寒が 1 月、冬至が 12 月）。区切りの月が節気の月より前（か同じ）なら、区切りから後はその年・前は前の年。
  // 区切りの月が節気の月より後（立春を 8 月で区切る、など）なら、区切りから後は次の年・前はその年。
  const termMonth = (SOLAR_TERMS.findIndex((t) => t.id === id) >> 1) + 1;
  return start <= termMonth ? (m >= start ? y : y - 1) : m >= start ? y + 1 : y;
}

type Shown = { year: number; date: string; at: string; sourceName: string; sourceUrl: string | null; quote: string };
export type ReadingTerm =
  /** 暦要項にある年：正式な日時。 */
  | ({ kind: "naoj"; yoko: Shown } & Shown)
  /** 暦要項にまだ無い年：アプリの計算の値（分まで。暦要項と 1 分ほどずれることがある）。本文は「計算では」と断る。 */
  | ({ kind: "computed"; yoko: Shown } & Shown)
  /** 日時を言えない年。本文は日時の文を出さない。図は yoko の年で描く。 */
  | { kind: "none"; year: number; yoko: Shown };
// yoko は、出典に使う暦要項の年の日時：naoj のときは見せている年、そのほかは、アプリの表にあるいちばん新しい年。
// 「暦要項として発表されています」の文の出典と、日時を言えない年に図を描く年に使う。

const yokoOf = (year: number) => ({
  sourceName: `国立天文台 暦計算室「令和${year - 2018}年（${year}）暦要項 二十四節気および雑節」`,
  sourceUrl: `https://eco.mtk.nao.ac.jp/koyomi/yoko/${year}/rekiyou${String(year).slice(2)}2.html`,
});

/** 読む日（既定は今日）に見せる節気の日時。 */
export function readingTerm(id: SolarTermId, today: string = jstToday(), src: SolarTermSources = SOLAR_TERM_SOURCES): ReadingTerm {
  const year = readingYearOf(id, today);
  const shown = (y: number): (Shown & { kind: "naoj" | "computed" }) | null => {
    const m = solarTermOf(y, id, src);
    if (m == null || m.date == null) return null;
    const quote = `${m.ja} ${+m.date.slice(5, 7)}月${+m.date.slice(8, 10)}日 ${m.at}`;
    return m.source === "naoj"
      ? { kind: "naoj", year: y, date: m.date, at: m.at, quote, ...yokoOf(y) }
      : { kind: "computed", year: y, date: m.date, at: m.at, quote, sourceName: m.ref, sourceUrl: null };
  };
  const years = Object.keys(src.table).map(Number).sort((a, b) => b - a);
  const latest = years.map((y) => shown(y)).find((x) => x?.kind === "naoj");
  if (!latest) throw new Error(`読みもの：${id} の日時が、暦要項の表のどの年にも無い（shared/solarTerms.ts を確かめる）`);
  const { kind: _kind, ...yoko } = latest;
  const t = shown(year);
  return t ? { ...t, yoko: t.kind === "naoj" ? (({ kind: _k, ...rest }) => rest)(t) : yoko } : { kind: "none", year, yoko };
}
