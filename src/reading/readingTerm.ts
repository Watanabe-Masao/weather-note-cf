// 読みものの本文が言う「節気の日時」の取り出し口（7 話に共通）。
// 日時は字で書かず、暦のデータ（shared/solarTerms.ts＝国立天文台の暦要項の写し）から読む。出典の名前と URL も年から作る。
// どの年を見せるかは、下の READING_TERM_YEAR の 1 か所で決める。今は話ごとに年を固定している
// （年が替わったとき、読む日から自動で選ぶかどうかは 7 話に共通の決めで、まだ決まっていない。決まったらここだけを替える）。
import { solarTermOf, type SolarTermId } from "../../shared/solarTerms";

/** 話ごとの、本文で見せる節気の年。 */
export const READING_TERM_YEAR: Readonly<Partial<Record<SolarTermId, number>>> = { toji: 2026 };

export type ReadingTerm = { year: number; date: string; at: string; sourceName: string; sourceUrl: string; quote: string };

/**
 * 読みものが見せる節気の日時。暦要項の表にある年だけを返す（計算の値は本文に出さない。表に無い年を指したら、組み立てで止まる）。
 */
export function readingTerm(id: SolarTermId, year: number | undefined = READING_TERM_YEAR[id]): ReadingTerm {
  const m = year == null ? null : solarTermOf(year, id);
  if (m == null || m.source !== "naoj" || m.date == null) throw new Error(`読みもの：${id} の ${year} 年の日時が暦要項の表に無い（shared/solarTerms.ts に足すか、READING_TERM_YEAR を直す）`);
  const yy = String(m.year).slice(2);
  return {
    year: m.year,
    date: m.date,
    at: m.at,
    sourceName: `国立天文台 暦計算室「令和${m.year - 2018}年（${m.year}）暦要項 二十四節気および雑節」`,
    sourceUrl: `https://eco.mtk.nao.ac.jp/koyomi/yoko/${m.year}/rekiyou${yy}2.html`,
    quote: `${m.ja} ${+m.date.slice(5, 7)}月${+m.date.slice(8, 10)}日 ${m.at}`,
  };
}
