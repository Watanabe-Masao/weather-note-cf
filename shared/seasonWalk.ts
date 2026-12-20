// 季節の歩み（道B の最初の出口、12/11 渡辺さん「この冬の歩み」の見本 v6 で OK）。
// 今の季節の日々を、平年の線と「ふつうの幅」に重ね、比べる年の同じ季節と上下に並べる。言葉の判定はしない（図と数だけ）。
// 決まり：
//  - 季節は気象庁の区切り（冬 12〜2月・春 3〜5月・夏 6〜8月・秋 9〜11月）。
//  - 季節の軸は月日（docs/wpe-research-rules.md 3-6）。冬の並びには 2/29 の枠を必ず入れ、無い年はその枠が空になる。
//  - 中心と段は「ふつう」の物差し（shared/usual.ts の 1 か所：最近 5 年のこの時季の実際の値。平年は使わない、12/20 渡辺さん）。
//    差は「ふつうの真ん中との差」（中心 mid からの差）。段は usualStepOf（ふつう・高め側・低め側）。
//  - 年ごとの数（平年との差の平均・段ごとの日数）は、その年の値のある日だけで数える（箱。日数を添える）。
//  - 2 つの年の差は、両方に値のある同じ月日だけで数える（組。日数を添える）。片方に無い日は、両方から外す。
import { type UsualScale, usualStepOf } from "./usual";
import { r1 } from "./wpe/ops/standing";

export { type SeasonName, seasonOf, seasonSoFarFrame, seasonGrid, dateIn } from "./seasonCalendar";

export type SeasonDay = {
  md: string;
  /** 表示の桁（小数1桁）に丸めた値。無い日は null。 */
  v: number | null;
  /** その日の「ふつう」の物差し（中心 mid と帯。無いときは null）。 */
  s: UsualScale | null;
  /** 資料不足（図には置くが、数には入れない）。 */
  ins?: boolean;
};

export type YearStats = {
  /** ふつうの真ん中との差の平均（℃、丸めない）。数える日が無ければ null。 */
  gap: number | null;
  normal: number;
  high: number;
  low: number;
  /** 数えた日数。 */
  days: number;
};

const usable = (d: SeasonDay): d is SeasonDay & { v: number; s: UsualScale } => d.v != null && d.s != null && !d.ins;

/** 年ごとの数（箱）：その年の値のある日だけで、ふつうの真ん中との差の平均と、ふつう・高め側・低め側の日数。 */
export function yearStats(days: readonly SeasonDay[]): YearStats {
  let s = 0;
  let normal = 0;
  let high = 0;
  let low = 0;
  let n = 0;
  for (const d of days) {
    if (!usable(d)) continue;
    s += r1(d.v - d.s.mid);
    n++;
    const st = usualStepOf(d.v, d.s);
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

/** 通算のずれ：季節の始まりからその日までの、ふつうの真ん中との差の平均（値の無い日は飛ばす）。最初の minDays 日に満たない所は null。 */
export function runningGap(days: readonly SeasonDay[], minDays = 3): (number | null)[] {
  let s = 0;
  let n = 0;
  return days.map((d) => {
    if (usable(d)) {
      s += r1(d.v - d.s.mid);
      n++;
    }
    return n >= minDays ? s / n : null;
  });
}
