// 主張：晴れが 2 日以上続いた中で、昼の風が北寄りに変わったか。変わったなら、昼の露点は前の日からどれだけ動いたか（12/27、記事から出た仮説 K-04 を確かめて型にした）。
// 画面にはつながない（毎日の記事の材料が使う）。
// 確かめたこと：高知の 2016-01〜2021-10 で、変わった日は 52 日のうち 33 日、ほかの日は 608 日のうち 66 日で、昼の露点が 3℃ 以上下がった
//   （research/article-hypotheses の k04-2.md・k04-2.txt。決め方は値を見る前に渡辺さんの OK）。日の選び方は、そこで数えたとおりにする（変えるなら数え直す）。
// 決まり（何が壊れるか、から）：
//   - 風が乾かしたのか、乾いた空気が来たので風も変わったのかは分からない。わけは言わず、2 つを並べるだけ。
//   - 変わっても乾かない日・湿る日がある。その日の露点の差をそのまま返し、「乾いた」と決めない。
//   - 向きは風速の重みを付けて平均する（windDirection.ts の windSummary は重みなし）。風速の強さは言わない（2023-03-02 に計器の高さが変わった）。
//   - 使う時刻に値の無い日は断る。
import { addDays } from "../dates";
import { type WindDirId, windDirAt } from "../ids/windDir";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";
import { windOf } from "../windDirection";
import { r1 } from "../wpe/ops/standing";

export const NORTH_DRY_STATION = "47893";
/** 露点がこれだけ下がったら「大きく乾いた」と数えた（℃）。 */
export const DRY_DROP = 3;
/** 確かめたときの日数。 */
export const NORTH_DRY_BASE = { from: "2016-01", to: "2021-10", turned: { n: 52, dry: 33 }, other: { n: 608, dry: 66 } } as const;
const WIND_HOURS = [11, 12, 13] as const;
const DEW_HOURS = [12, 13, 14, 15] as const;
/** 日の出から日の入りまでを含む時刻（夜の空欄は数えない）と、日照の値が要る時間の数。 */
const SUN_HOURS = { from: 6, to: 19, need: 9 } as const;

export type NorthDryClaim =
  | { kind: "ok"; station: string; date: string; /** 昼の風が北寄りに変わったか。 */ turned: boolean; wind: { before: WindDirId; after: WindDirId }; /** 12〜15 時の露点の平均と、前の日との差（℃）。 */ dew: { before: number; after: number; d: number }; /** 3℃ 以上下がったか。 */ dry: boolean }
  | { kind: "none"; why: "station" | "noValue" | "notSunny" };

/** 角度が北寄り（北西〜北東の 5 方位の幅）か。 */
const isNorth = (deg: number) => deg >= 303.75 || deg < 56.25;

/** rows：その日と前の日の、1 時間ごとの観測の行。 */
export function northDryOf(x: { station: string; date: string; rows: readonly WeatherRow[] }): NorthDryClaim {
  if (x.station !== NORTH_DRY_STATION) return { kind: "none", why: "station" };
  const at = new Map(x.rows.filter((r) => r.type === "actual").map((r) => [`${r.date}/${r.n}`, r]));
  const num = (d: string, h: number, k: string): number | null => {
    const r = at.get(`${d}/${h}`);
    return typeof r?.[k] === "number" && r.quality[k] !== "insufficient" ? (r[k] as number) : null;
  };
  const sunny = (d: string): boolean | null => {
    const rain = Array.from({ length: 24 }, (_, i) => num(d, i + 1, "rain"));
    const sun = Array.from({ length: SUN_HOURS.to - SUN_HOURS.from + 1 }, (_, i) => num(d, SUN_HOURS.from + i, "sun")).filter((v) => v !== null);
    if (rain.includes(null) || sun.length < SUN_HOURS.need) return null;
    return meets(TH.sunnyDay, r1(sun.reduce((a, b) => a + b, 0))) && rain.every((v) => v === 0);
  };
  const windAt = (d: string): number | null => {
    let e = 0;
    let n = 0;
    for (const h of WIND_HOURS) {
      const r = at.get(`${d}/${h}`);
      const dir = r ? windOf(r) : null;
      const speed = num(d, h, "wind");
      if (dir === null || speed === null) return null;
      if (dir === "calm") continue;
      e += speed * Math.sin((dir * Math.PI) / 180);
      n += speed * Math.cos((dir * Math.PI) / 180);
    }
    return Math.hypot(e, n) < 1e-9 ? null : ((Math.atan2(e, n) * 180) / Math.PI + 360) % 360;
  };
  /** 12〜15 時の露点の合計を、0.1℃ の刻みの整数で（小数の誤差で、ちょうど 3℃ が外れないように）。 */
  const dewAt = (d: string): number | null => {
    const v = DEW_HOURS.map((h) => num(d, h, "dew"));
    return v.includes(null) ? null : v.reduce<number>((a, b) => a + Math.round(b! * 10), 0);
  };
  const prev = addDays(x.date, -1);
  const sun = [sunny(prev), sunny(x.date)];
  if (sun.includes(false)) return { kind: "none", why: "notSunny" };
  const [w0, w1, t0, t1] = [windAt(prev), windAt(x.date), dewAt(prev), dewAt(x.date)];
  if (sun.includes(null) || w0 === null || w1 === null || t0 === null || t1 === null) return { kind: "none", why: "noValue" };
  const mean = (t: number) => r1(t / 10 / DEW_HOURS.length);
  return { kind: "ok", station: x.station, date: x.date, turned: isNorth(w1) && !isNorth(w0), wind: { before: windDirAt(w0), after: windDirAt(w1) }, dew: { before: mean(t0), after: mean(t1), d: r1((t1 - t0) / 10 / DEW_HOURS.length) }, dry: t1 - t0 <= -DRY_DROP * 10 * DEW_HOURS.length };
}
