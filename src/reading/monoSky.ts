// 共通ページ「季節の、ものさし」の図の計算（描き方は ./monoFigs.tsx）。今の年は shared/sunTimes.ts（8 話と同じ芯）、昔の年は自転軸の傾きの式だけで出す。
// 数は丸めずに渡す。丸めるのは字にするときの 1 回だけ。
import { altitudeCrossing, solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { addDays } from "./playFigs";
import { YEAR_NORMALS } from "./yearNormals";

export const MONO_YEAR = 2027;
const RAD = Math.PI / 180;
export type Spot = { lat: number; lon: number };
export const spotOf = (town: string): Spot => stationLatLon(YEAR_NORMALS.find((x) => x.town === town)!.blockNo)!;
/** 1 月 1 日から n 日目の日付（0 から）。 */
export const dateAt = (n: number) => addDays(`${MONO_YEAR}-01-01`, n);
export const DAYS = 365;
/** 図に名前を出す 8 つの節気（2027 年、暦要項の日付）。 */
export const EIGHT_DAYS = [["立春", "02-04"], ["春分", "03-21"], ["立夏", "05-06"], ["夏至", "06-21"], ["立秋", "08-08"], ["秋分", "09-23"], ["立冬", "11-08"], ["冬至", "12-22"]] as const;
export const indexOf = (mmdd: string) => Math.round((Date.parse(`${MONO_YEAR}-${mmdd}`) - Date.parse(`${MONO_YEAR}-01-01`)) / 86_400_000);
export const MARK = Object.fromEntries(EIGHT_DAYS.map(([w, d]) => [w, indexOf(d)])) as Record<(typeof EIGHT_DAYS)[number][0], number>;
export const termAt = (i: number) => EIGHT_DAYS.find(([w]) => MARK[w] === i)?.[0] ?? "";

/** 一年ぶんの帯：日の出・真昼・日の入り（0 時からの分）と昼の長さ。終わりに次の年の 1 日を足す（「次の日まで」のため）。 */
export const yearDays = (at: Spot) =>
  Array.from({ length: DAYS + 1 }, (_, k) => {
    const date = dateAt(k);
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    return { date, rise, set, noon: solarNoon(date, at.lon), len: set - rise };
  });

/** 太陽の半径と、地平線の近くで空気が浮き上がらせる幅（度）。足すと、アプリの日の出・日の入り（shared/sunTimes.ts）の 0.833 度になる。 */
export const SUN_R = 16 / 60;
export const LIFT = 0.833 - SUN_R;
export type Count = { edge: boolean; air: boolean };
/** その数え方で日の入りとなるときの、太陽のまん中のほんとうの高さ（度）。 */
export const setAltitude = ({ edge, air }: Count) => 0 - (edge ? SUN_R : 0) - (air ? LIFT : 0);
/** その数え方の昼の長さ（分）。 */
export const dayBy = (date: string, at: Spot, c: Count) => altitudeCrossing(date, setAltitude(c), false, at.lat, at.lon)! - altitudeCrossing(date, setAltitude(c), true, at.lat, at.lon)!;

/** 長さ 1 メートルの棒の影（メートル）。太陽のまん中が地平線の高さか、それより下なら影は無い（null）。 */
export const shadowOf = (alt: number) => (alt > 0 ? 1 / Math.tan(alt * RAD) : null);
/** 同じ幅の光が、水平な地面に広がる倍率。 */
export const spreadOf = (alt: number) => 1 / Math.sin(alt * RAD);
export const heightAt = (date: string, min: number, at: Spot) => solarAltitude(date, min, at.lat, at.lon);

/** 昼の長さが i の日と同じくらいになる、もう一日（夏至・冬至をはさんだ反対の側で、いちばん差の小さい日）。夏至と冬至の日には無い（null）。 */
export function twinOf(lens: readonly number[], i: number): number | null {
  const top = MARK["夏至"], low = MARK["冬至"];
  if (i === top || i === low) return null;
  const up = (k: number) => k < top || k > low;
  let best = -1;
  for (let k = 0; k < DAYS; k++) if (k !== top && k !== low && up(k) !== up(i) && (best < 0 || Math.abs(lens[k]! - lens[i]!) < Math.abs(lens[best]! - lens[i]!))) best = k;
  return best;
}

/** いちばん高い（低い）値の日の、はじめと終わり。平年値は同じ値が何日か続く町がある。 */
export function peakOf(xs: readonly number[], sign: 1 | -1): readonly [number, number] {
  const top = Math.max(...xs.map((x) => x * sign));
  return [xs.findIndex((x) => x * sign === top), xs.findLastIndex((x) => x * sign === top)];
}

/** 自転軸の傾き（度）。Laskar 1986 の式。使えるのは今から前後一万年。 */
export function tiltOf(year: number): number {
  const t = (year - 2000) / 10_000;
  const sum = [-4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45].reduce((s, c, k) => s + c * t ** (k + 1), 84381.448);
  return sum / 3600;
}
/** 赤道から北へ decl 度の太陽の、真昼から h 時間の高さ（度）。 */
export const pathHeight = (decl: number, h: number, lat: number) => Math.asin(Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(h * 15 * RAD)) / RAD;
/** その太陽の、昼の長さ（分）。数え方は今のこよみと同じ（上の縁、空気の分）。 */
export const pathDay = (decl: number, lat: number) => (8 / RAD) * Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) / (Math.cos(lat * RAD) * Math.cos(decl * RAD)));
/** 年前の空と今の空の、同じ節気の日どうしのちがい（＋は昔のほうが高い・長い）。 */
export function ago(years: number, lat: number) {
  const now = tiltOf(MONO_YEAR), old = tiltOf(MONO_YEAR - years);
  const gap = (f: (decl: number) => number, s: 1 | -1) => f(s * old) - f(s * now);
  const high = (d: number) => pathHeight(d, 0, lat), day = (d: number) => pathDay(d, lat);
  return { now, old, summerHigh: gap(high, 1), winterHigh: gap(high, -1), summerDay: gap(day, 1), winterDay: gap(day, -1) };
}
/** 昔へ戻せる年数と、1 目盛りの年数。 */
export const AGO_MAX = 10_000;
export const AGO_STEP = 100;
/** この年数より昔は「目安」と書く（傾きの式を、別の式と照らせたのが三千年前まで）。 */
export const AGO_SURE = 3000;
