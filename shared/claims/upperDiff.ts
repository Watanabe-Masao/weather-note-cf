// 主張：高層の観測を、前の回（12 時間前）と、前の日の同じ時刻と比べる（12/28 渡辺さんの札「この順で全部進める」の 2 番目。記事から出た型の候補）。
// 画面にはつながない（毎日の記事の材料が使う）。
// 決まり（何が壊れるか、から）：
//   - 同じ地点・同じ気圧面どうしだけを比べる。無い面・欠けた値は「分からない」（null）で、0 にしない。
//   - 差は、見せる桁（気温・露点 0.1℃、湿度 1%）にそろえてから引く。
//   - 露点は気温と湿度からの計算（shared/vapor.ts）。発表値ではないと、使う側の文にも書く。
//   - 高知の真上の値ではない。空気が入れ替わった、のようなわけは言わない。
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import { dewPointOf } from "../vapor";

const DIGITS = digitsOf("℃");
export interface UpperLevel {
  hPa: number;
  temp: number | null;
  humidity: number | null;
}
export interface UpperValue {
  temp: number | null;
  humidity: number | null;
  /** 計算した露点。 */
  dew: number | null;
}
export interface UpperDiffLevel {
  hPa: number;
  now: UpperValue;
  /** この回 − 前の回。 */
  round: UpperValue;
  /** この回 − 前の日の同じ時刻。 */
  day: UpperValue;
}
export type UpperDiffClaim = { kind: "ok"; levels: UpperDiffLevel[] } | { kind: "none"; why: "noValue" };

const NONE: UpperValue = { temp: null, humidity: null, dew: null };
function valueOf(l: UpperLevel | undefined): UpperValue {
  if (!l) return NONE;
  const dew = l.temp === null || l.humidity === null ? null : dewPointOf(l.temp, l.humidity);
  return { temp: l.temp === null ? null : roundJma(l.temp, DIGITS), humidity: l.humidity, dew: dew === null ? null : roundJma(dew, DIGITS) };
}
const minus = (a: number | null, b: number | null) => (a === null || b === null ? null : roundJma(a - b, DIGITS));
const diff = (a: UpperValue, b: UpperValue): UpperValue => ({ temp: minus(a.temp, b.temp), humidity: minus(a.humidity, b.humidity), dew: minus(a.dew, b.dew) });

/** now：この回。round：前の回（12 時間前）。day：前の日の同じ時刻。同じ地点の、気圧面ごとの値。取れなかった回は null。 */
export function upperDiffOf(x: { now: readonly UpperLevel[]; round: readonly UpperLevel[] | null; day: readonly UpperLevel[] | null }): UpperDiffClaim {
  const at = (ls: readonly UpperLevel[] | null, hPa: number) => valueOf(ls?.find((l) => l.hPa === hPa));
  const levels = x.now.map((l) => {
    const now = valueOf(l);
    return { hPa: l.hPa, now, round: diff(now, at(x.round, l.hPa)), day: diff(now, at(x.day, l.hPa)) };
  });
  const known = levels.some((l) => [l.round, l.day].some((d) => d.temp !== null || d.humidity !== null));
  return known ? { kind: "ok", levels } : { kind: "none", why: "noValue" };
}
