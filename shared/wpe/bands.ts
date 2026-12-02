// 時間の区切りで系列を切る（WPE Phase 2・V15-2-02、2026-12-02）。
// 区切りの正本は shared/timeBands.ts（時刻基準・太陽基準、11/30 渡辺さん）。ここはその区切りで、演算に渡す系列を切るだけ（まとめるのは演算）。
//
//   bandSeries   … 1日の中の区切り（午前・午後、3・6時間ごと、気象庁の最高・最低の範囲、太陽の8区分）で、1時間の系列を切る。
//                  1時間の値を区切りに入れる決まりは timeBands の hoursOf と同じ（n 時の値は n:00 の時刻で入れ、from < n×60 ≤ to）。
//                  太陽基準の境目は1時間の境目と合わないので、入る時間の端（(最初の n−1):00〜最後の n:00）を対象の期間にし、
//                  区切りの本当の境目と、時間の端に寄せたこと（snapped）を系列に残す（区間の値は1時間より細かく分けられないため）。
//   recentDays   … 「この日を含む直近 N 日」（DS-11）で、日の系列を切る。
//   calendarDays … 暦の範囲（月・年など、[from, to] の日付）で、日の系列を切る。
//   sameBand     … 合わせる系列が同じ区切りか（基準を混ぜない：時刻基準と太陽基準を1つの計算で混ぜない、11/30 の決まり）。
import { type Band, type BandSet, BAND_SETS, type Basis, hoursOf } from "../timeBands";
import type { Where } from "../dayParts";
import type { Series } from "./types";

/** 系列に付ける区切りの印（結果の subject.band になる）。 */
export interface SeriesBand {
  /** 区切りの組（"clock.half"・"sun.day" …）。 */
  set: string;
  /** 組の中の区切り（"am"・"morning" …）。 */
  id: string;
  label: string;
  basis: Basis;
  date: string;
  /** 区切りの本当の境目（その日の 0:00 からの分）。 */
  fromMin: number;
  toMin: number;
  /** 1時間の値の端に寄せたか（太陽基準など、境目が1時間の境目と合わないとき）。 */
  snapped: boolean;
}

const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const isoOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const dateOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const bandSetOf = (id: string): BandSet | undefined => BAND_SETS.find((b) => b.id === id);

/** その日のその区切り。組・区切りが無ければ投げる（呼ぶ側の誤り）。 */
export function bandOf(setId: string, bandId: string, date: string, where: Where): Band {
  const set = bandSetOf(setId);
  if (!set) throw new Error(`区切りの組が無い：${setId}`);
  const b = set.bands(date, where).find((x) => x.id === bandId);
  if (!b) throw new Error(`区切りが無い：${setId} の ${bandId}`);
  return b;
}

/**
 * 1時間の系列を、その日のその区切りで切る。入る1時間が無ければ null（区切りが1時間より短く、どの n:00 も入らない）。
 * 切った系列の対象の期間（frame）は、入る時間の端：最初の n の (n−1):00 〜 最後の n:00（24時は次の日の 0:00）。
 */
export function bandSeries(s: Series, setId: string, bandId: string, date: string, where: Where): Series | null {
  if (s.grain !== "1h") throw new Error(`1時間の系列だけを区切りで切れる：${s.var}（${s.grain}）`);
  const set = bandSetOf(setId)!;
  const b = bandOf(setId, bandId, date, where);
  const hours = hoursOf(b);
  if (!hours.length) return null;
  const from = dayMs(date) + (hours[0] - 1) * 3_600_000;
  const to = dayMs(date) + hours[hours.length - 1] * 3_600_000;
  const inside = (t: string) => {
    const ms = Date.parse(`${t.slice(0, 16)}:00Z`);
    return ms > from && ms <= to;
  };
  const band: SeriesBand = {
    set: set.id,
    id: b.id,
    label: b.label,
    basis: b.basis,
    date,
    fromMin: b.from,
    toMin: b.to,
    snapped: b.from !== (hours[0] - 1) * 60 || b.to !== hours[hours.length - 1] * 60,
  };
  return { ...s, frame: { from: isoOfMs(from), to: isoOfMs(to) }, points: s.points.filter((p) => inside(p.t)), band };
}

/** 日の系列を「この日を含む直近 N 日」で切る（DS-11）。対象の期間は [end−(N−1) の日, end の次の日)。 */
export function recentDays(s: Series, end: string, n: number): Series {
  if (s.grain !== "1d") throw new Error(`日の系列だけを日の範囲で切れる：${s.var}（${s.grain}）`);
  if (!(Number.isInteger(n) && n >= 1)) throw new Error(`日の数は 1 以上の整数：${n}`);
  const first = dateOfMs(dayMs(end) - (n - 1) * 86_400_000);
  return calendarDays(s, first, end);
}

/** 日の系列を暦の範囲 [from, to]（両端の日を含む）で切る。 */
export function calendarDays(s: Series, from: string, to: string): Series {
  if (s.grain !== "1d") throw new Error(`日の系列だけを日の範囲で切れる：${s.var}（${s.grain}）`);
  if (from > to) throw new Error(`日の範囲が逆：${from}〜${to}`);
  const next = dateOfMs(dayMs(to) + 86_400_000);
  return { ...s, frame: { from, to: next }, points: s.points.filter((p) => p.t.slice(0, 10) >= from && p.t.slice(0, 10) <= to) };
}

/**
 * 合わせる系列が同じ区切りか（11/30：時刻基準と太陽基準を1つの計算で混ぜない）。
 * どれにも区切りが無ければよい。一部だけにある・組や区切りや日が違う・基準が違う、は理由の文を返す（無ければ null）。
 */
export function bandMismatch(series: readonly Pick<Series, "band">[]): string | null {
  const bs = series.map((s) => s.band);
  if (bs.every((b) => !b)) return null;
  if (bs.some((b) => !b)) return "区切りで切った系列と切っていない系列が混ざる";
  const [a, ...rest] = bs as SeriesBand[];
  for (const b of rest) {
    if (b.basis !== a.basis) return `時刻基準と太陽基準が混ざる（${a.set}・${b.set}）`;
    if (b.set !== a.set || b.id !== a.id || b.date !== a.date) return `区切りが違う（${a.set}:${a.id} ${a.date}・${b.set}:${b.id} ${b.date}）`;
  }
  return null;
}

/** 区切りの名前（結果の subject.band）："clock.half:am"。 */
export const bandKey = (b: Pick<SeriesBand, "set" | "id">) => `${b.set}:${b.id}`;

