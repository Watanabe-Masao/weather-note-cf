// 主張：1 時間ごとの値を、前の日の同じ時刻と比べる（12/28 渡辺さんの札「夜の冷え方と、前の日の同じ時刻との差」。記事から出た型の候補）。
// 画面にはつながない（毎日の記事の材料が使う）。
//   nightFallOf：17 時から 24 時までにどれだけ下がったか、そのあと 9 時までにどれだけ下がったか。17〜24 時は、前の日とこの日の 2 つを並べる。
//   hourDiffOf ：気温か露点の、24 回の「前の日の同じ時刻との差」。低い・高い・同じの回数と、時刻の順の並び、いちばん大きい差。
//   hourStepOf ：気温か露点が、1 時間でいちばん大きく下がった・上がった時刻と、その前後の風向。0 時から 1 時の動きは、前の日の 24 時から数える。
// どれも高知のほか、周りの地点にも使う（天気の記録の無い地点では、天気の回数は「分からない」になる）。
// 決まり（何が壊れるか、から）：
//   - 17 時は時計で決めた線（記事が数えてきた時刻）。冬は日の入りのころ、夏はまだ日が高い。日の入りからの下がりとは言わず、時刻で書く。
//   - 24 時は、その日の終わりの値（次の日の 0 時）。前の日の 24 時の続きが、この日の 1 時。
//   - いちばん低い値は、1〜9 時の毎正時の中の値。一日の最低気温（分ごとの値）より高いことがあるので、最低気温とは呼ばない。
//   - 差は、見せる桁（0.1℃）にそろえてから引く。0.1℃ の差も「低い」「高い」に数える（大きさは差の幅で見る）。
//   - 欠けた時刻は「分からない」に残し、0 や「同じ」にしない。欠けが 1 つでもあれば、いちばんは言わない。
//   - 雲が無いから冷えた、のようなわけは言わない。天気の記録の回数を並べるだけ。
import { addDays } from "../dates";
import { DAY_KINDS, type DayKind, dayKindOfText } from "../dayKinds";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import type { WeatherRow } from "../types";

const DIGITS = digitsOf("℃");
/** 夕方の線・一日の終わり・次の朝の終わり（時）。 */
export const NIGHT_FALL = { from: 17, to: 24, until: 9 } as const;
const HOURS = 24;

const shown = (v: number) => roundJma(v, DIGITS);
const minus = (a: number, b: number) => shown(a - b);
/** その日の n 時の観測の行を引く。同じ時刻の行が 2 つあれば、どちらが正しいか決められないので、欠けとする（src/bandRow.ts と同じ決まり。並びで答えが変わらないように）。 */
export const rowsAt = (rows: readonly WeatherRow[]) => {
  const at = new Map<string, WeatherRow | null>();
  for (const r of rows) if (r.type === "actual") at.set(`${r.date}/${r.n}`, at.has(`${r.date}/${r.n}`) ? null : r);
  return (date: string, n: number) => at.get(`${date}/${n}`) ?? undefined;
};
/** 見せる桁の値。無い・資料不足なら null。 */
const valueOf = (r: WeatherRow | undefined, k: HourDiffItem): number | null => (typeof r?.[k] === "number" && r.quality[k] !== "insufficient" ? shown(r[k] as number) : null);

/** date の朝へ続く夜の気温：前の日の 17 時から 24 時と、その日の 1 時から 9 時までの 17 個を、時刻の順に。1 つでも値が無ければ null。 */
export function nightTempsOf(date: string, rows: readonly WeatherRow[]): { date: string; n: number; v: number }[] | null {
  const at = rowsAt(rows);
  const hours = Array.from({ length: NIGHT_FALL.to - NIGHT_FALL.from + 1 + NIGHT_FALL.until }, (_, i) => {
    const n = NIGHT_FALL.from + i;
    return n <= NIGHT_FALL.to ? { date: addDays(date, -1), n } : { date, n: n - NIGHT_FALL.to };
  });
  const temps = hours.flatMap((h) => {
    const v = valueOf(at(h.date, h.n), "temp");
    return v === null ? [] : [{ ...h, v }];
  });
  return temps.length === hours.length ? temps : null;
}

/** 17 時から 24 時まで。d は下がった分（上がったなら負）。 */
export interface EveningFall {
  from: number;
  to: number;
  d: number;
  /** 17〜24 時の 8 回の天気の記録の数と、記録の無い・読めない回数。 */
  sky: Record<DayKind, number>;
  unknown: number;
}
export type NightFallClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      /** 前の日の 17 時から 24 時（値が無ければ null）。 */
      before: EveningFall | null;
      /** 1〜9 時の毎正時のいちばん低い値と時刻。d は前の日の 24 時から、all は前の日の 17 時から下がった分。 */
      low: { v: number; at: number[]; d: number; all: number } | null;
      /** この日の 17 時から 24 時（値が無ければ null）。 */
      after: EveningFall | null;
    }
  | { kind: "none"; why: "noValue" };

/** rows：その日と前の日の、1 時間ごとの観測の行。 */
export function nightFallOf(x: { station: string; date: string; rows: readonly WeatherRow[] }): NightFallClaim {
  const at = rowsAt(x.rows);
  const fall = (date: string): EveningFall | null => {
    const from = valueOf(at(date, NIGHT_FALL.from), "temp");
    const to = valueOf(at(date, NIGHT_FALL.to), "temp");
    if (from === null || to === null) return null;
    const kinds = Array.from({ length: NIGHT_FALL.to - NIGHT_FALL.from + 1 }, (_, i) => dayKindOfText(at(date, NIGHT_FALL.from + i)?.weather));
    const sky = Object.fromEntries(DAY_KINDS.map((k) => [k, kinds.filter((v) => v === k).length])) as Record<DayKind, number>;
    return { from, to, d: minus(from, to), sky, unknown: kinds.filter((v) => v === null).length };
  };
  const before = fall(addDays(x.date, -1));
  const after = fall(x.date);
  if (!before && !after) return { kind: "none", why: "noValue" };
  const temps = Array.from({ length: NIGHT_FALL.until }, (_, i) => valueOf(at(x.date, i + 1), "temp"));
  const known = temps.filter((v) => v !== null);
  let low: Extract<NightFallClaim, { kind: "ok" }>["low"] = null;
  if (before && known.length === temps.length) {
    const v = Math.min(...known);
    low = { v, at: temps.flatMap((t, i) => (t === v ? [i + 1] : [])), d: minus(before.to, v), all: minus(before.from, v) };
  }
  return { kind: "ok", station: x.station, date: x.date, before, low, after };
}

export type HourDiffItem = "temp" | "dew";
/** 前の日の同じ時刻より：低い・高い・同じ・分からない。 */
export type HourSide = "low" | "high" | "same" | "unknown";
export interface HourSpan {
  side: HourSide;
  /** from 時から to 時まで（両端を含む）。 */
  from: number;
  to: number;
  /** その間の差の大きさ（符号なし）のいちばん小さい値と大きい値。 */
  least: number;
  most: number;
}
export type HourDiffClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      item: HourDiffItem;
      /** 1〜24 時の差（この日 − 前の日）。どちらかの値が無ければ null。 */
      d: (number | null)[];
      counts: Record<HourSide, number>;
      /** 時刻の順に、同じ側が続いた所。 */
      spans: HourSpan[];
      /** いちばん低い・高い差と時刻。その側の時刻が無いか、分からない時刻があれば null。 */
      lowest: { d: number; at: number[] } | null;
      highest: { d: number; at: number[] } | null;
    }
  | { kind: "none"; why: "noValue" };

const sideOf = (d: number | null): HourSide => (d === null ? "unknown" : d < 0 ? "low" : d > 0 ? "high" : "same");

/** rows：その日と前の日の、1 時間ごとの観測の行。 */
export function hourDiffOf(x: { station: string; date: string; item: HourDiffItem; rows: readonly WeatherRow[] }): HourDiffClaim {
  const at = rowsAt(x.rows);
  const prev = addDays(x.date, -1);
  const d = Array.from({ length: HOURS }, (_, i) => {
    const a = valueOf(at(prev, i + 1), x.item);
    const b = valueOf(at(x.date, i + 1), x.item);
    return a === null || b === null ? null : minus(b, a);
  });
  const known = d.filter((v) => v !== null);
  if (!known.length) return { kind: "none", why: "noValue" };
  const counts: Record<HourSide, number> = { low: 0, high: 0, same: 0, unknown: 0 };
  const spans: HourSpan[] = [];
  d.forEach((v, i) => {
    const side = sideOf(v);
    const size = Math.abs(v ?? 0);
    counts[side] += 1;
    const last = spans.at(-1);
    if (last?.side === side) Object.assign(last, { to: i + 1, least: Math.min(last.least, size), most: Math.max(last.most, size) });
    else spans.push({ side, from: i + 1, to: i + 1, least: size, most: size });
  });
  const edge = (v: number) => ({ d: v, at: d.flatMap((w, i) => (w === v ? [i + 1] : [])) });
  const full = counts.unknown === 0;
  return { kind: "ok", station: x.station, date: x.date, item: x.item, d, counts, spans, lowest: full && counts.low ? edge(Math.min(...known)) : null, highest: full && counts.high ? edge(Math.max(...known)) : null };
}

/** 1 時間の動き。at 時の値と、その 1 時間前の値の差。 */
export interface HourStep {
  at: number;
  d: number;
  /** 1 時間前と、その時刻の風向（無ければ null）。 */
  wind: [string | null, string | null];
}
export type HourStepClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      item: HourDiffItem;
      /** いちばん大きく下がった・上がった所（同じ大きさなら全部）。下がった・上がった時刻が無ければ空。 */
      fall: HourStep[];
      rise: HourStep[];
    }
  | { kind: "none"; why: "gap" };

/** rows：その日と前の日の、1 時間ごとの観測の行。24 回の動きのどれかが分からなければ、いちばんは言わない。 */
export function hourStepOf(x: { station: string; date: string; item: HourDiffItem; rows: readonly WeatherRow[] }): HourStepClaim {
  const at = rowsAt(x.rows);
  const row = (n: number) => (n === 0 ? at(addDays(x.date, -1), HOURS) : at(x.date, n));
  const windOf = (n: number) => (typeof row(n)?.direction === "string" ? (row(n)?.direction as string) : null);
  const steps: HourStep[] = [];
  for (let n = 1; n <= HOURS; n++) {
    const a = valueOf(row(n - 1), x.item);
    const b = valueOf(row(n), x.item);
    if (a === null || b === null) return { kind: "none", why: "gap" };
    steps.push({ at: n, d: minus(b, a), wind: [windOf(n - 1), windOf(n)] });
  }
  const low = Math.min(...steps.map((s) => s.d));
  const high = Math.max(...steps.map((s) => s.d));
  return { kind: "ok", station: x.station, date: x.date, item: x.item, fall: low < 0 ? steps.filter((s) => s.d === low) : [], rise: high > 0 ? steps.filter((s) => s.d === high) : [] };
}
