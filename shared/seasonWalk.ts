// 季節の歩み（道B の最初の出口、12/11 渡辺さん「この冬の歩み」の見本 v6 で OK）。
// 今の季節の日々を、平年の線と「ふつうの幅」に重ね、比べる年の同じ季節と上下に並べる。言葉の判定はしない（図と数だけ）。
// 決まり：
//  - 季節は気象庁の区切り（冬 12〜2月・春 3〜5月・夏 6〜8月・秋 9〜11月）。
//  - 季節の軸は月日（docs/wpe-research-rules.md 3-6）。冬の並びには 2/29 の枠を必ず入れ、無い年はその枠が空になる。
//  - 平年との差の段は、今の「気温の立ち位置」と同じ物差し（shared/normalSpread.ts の散らばり、normalStep）。
//  - 年ごとの数（平年との差の平均・段ごとの日数）は、その年の値のある日だけで数える（箱。日数を添える）。
//  - 2 つの年の差は、両方に値のある同じ月日だけで数える（組。日数を添える）。片方に無い日は、両方から外す。
import { addDays } from "./dates";
import { normalStep, r1, type Spread } from "./wpe/ops/standing";

export type SeasonName = "冬" | "春" | "夏" | "秋";

/** その日を含む季節（気象庁の区切り）。start は季節の最初の日、startYear は始まりの年。 */
export function seasonOf(date: string): { name: SeasonName; startYear: number; startMonth: 12 | 3 | 6 | 9 } {
  const y = +date.slice(0, 4);
  const m = +date.slice(5, 7);
  if (m === 12) return { name: "冬", startYear: y, startMonth: 12 };
  if (m <= 2) return { name: "冬", startYear: y - 1, startMonth: 12 };
  if (m <= 5) return { name: "春", startYear: y, startMonth: 3 };
  if (m <= 8) return { name: "夏", startYear: y, startMonth: 6 };
  return { name: "秋", startYear: y, startMonth: 9 };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * その日を含む季節の、その日の前の日までの期間（frame、to は含まない。WPE の期間の入口と同じ形）。「今冬のいちばん低い最低気温」の期間
 * （shared/claims/periodLow.ts）と、その言葉の照らし（shared/words/minLow.ts）が同じ正本を読む（12/18 外部審査 R6-06：言葉が集計の入口を読まない）。
 * 季節の初めの日は from と to が同じ（空）。
 */
export function seasonSoFarFrame(date: string): { from: string; to: string } {
  const s = seasonOf(date);
  return { from: `${s.startYear}-${pad(s.startMonth)}-01`, to: date };
}

/** 季節の月日の並び（冬は 2/29 の枠を入れる）。 */
export function seasonGrid(startMonth: 12 | 3 | 6 | 9): string[] {
  const months = startMonth === 12 ? [12, 1, 2] : [startMonth, startMonth + 1, startMonth + 2];
  const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const out: string[] = [];
  for (const m of months) for (let d = 1; d <= days[m - 1]; d++) out.push(`${pad(m)}-${pad(d)}`);
  return out;
}

/** 季節の始まりの年と月日から、その年の日付（無い 2/29 は null）。 */
export function dateIn(startYear: number, startMonth: 12 | 3 | 6 | 9, md: string): string | null {
  const m = +md.slice(0, 2);
  const y = startMonth === 12 && m <= 2 ? startYear + 1 : startYear;
  const d = `${y}-${md}`;
  if (md === "02-29") return addDays(`${y}-02-28`, 1) === d ? d : null;
  return d;
}

export type SeasonDay = {
  md: string;
  /** 表示の桁（小数1桁）に丸めた値。無い日は null。 */
  v: number | null;
  /** 平年（無いときは null）。 */
  n: number | null;
  /** 散らばりの境目 [50%, 80%, 95%]（無いときは null）。 */
  p: Spread | null;
  /** 資料不足（図には置くが、数には入れない）。 */
  ins?: boolean;
};

export type YearStats = {
  /** 平年との差の平均（℃、丸めない）。数える日が無ければ null。 */
  gap: number | null;
  normal: number;
  high: number;
  low: number;
  /** 数えた日数。 */
  days: number;
};

const usable = (d: SeasonDay): d is SeasonDay & { v: number; n: number; p: Spread } => d.v != null && d.n != null && d.p != null && !d.ins;

/** 年ごとの数（箱）：その年の値のある日だけで、平年との差の平均と、ふつう・高め側・低め側の日数。 */
export function yearStats(days: readonly SeasonDay[]): YearStats {
  let s = 0;
  let normal = 0;
  let high = 0;
  let low = 0;
  let n = 0;
  for (const d of days) {
    if (!usable(d)) continue;
    const gap = r1(d.v - d.n);
    s += gap;
    n++;
    const st = normalStep(gap, d.p);
    if (st === 0) normal++;
    else if (st > 0) high++;
    else low++;
  }
  return { gap: n ? s / n : null, normal, high, low, days: n };
}

/** 2 つの年の差（組）：両方に値のある同じ月日だけで、(a − b) の平均。 */
export function pairGap(a: readonly SeasonDay[], b: readonly SeasonDay[]): { gap: number | null; days: number } {
  const bm = new Map(b.map((d) => [d.md, d]));
  let s = 0;
  let n = 0;
  for (const x of a) {
    const y = bm.get(x.md);
    if (x.v == null || x.ins || !y || y.v == null || y.ins) continue;
    s += x.v - y.v;
    n++;
  }
  return { gap: n ? s / n : null, days: n };
}

/** 通算のずれ：季節の始まりからその日までの、平年との差の平均（値の無い日は飛ばす）。最初の minDays 日に満たない所は null。 */
export function runningGap(days: readonly SeasonDay[], minDays = 3): (number | null)[] {
  let s = 0;
  let n = 0;
  return days.map((d) => {
    if (usable(d)) {
      s += r1(d.v - d.n);
      n++;
    }
    return n >= minDays ? s / n : null;
  });
}
