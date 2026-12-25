// 月の概要のレポートの部品（src/ui/MonthReview.tsx から移した、12/12 段1 月年 rd-1c）。
import { dayRangeOf } from "../shared/claims/dayRange";
import { addDays } from "../shared/dates";
import { isInsufficient } from "../shared/availability";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { num } from "./design/format";

/**
 * 目立った日の 1 つ：名前、選んだ日と値（無ければ null）、値の書き方、比べられた日の数（used）と、比べるはずの日の数（of）。
 * dates は同じ値（見せる桁で同じ）の日すべて（12/12 渡辺さん：日付を並べる）。
 */
export interface Standout {
  label: string;
  p: { dates: string[]; v: number } | null;
  fmt: (v: number) => string;
  used: number;
  of: number;
}

/**
 * 目立った日（いちばん暑い・寒い・寒暖差・前の日からの変化・雨）。rows は days と同じ数・同じ順の日の行。
 * - 資料不足の値では選ばない（DS-10、ui-9）。
 * - 前の日からの変化は、暦の前の日がある日だけ（欠けや選んだ日の間をまたがない：全体レビュー D-05、12/12 意味修正）。
 * - 同じ値（見せる 0.1 の桁で同じ）の日は全部挙げる（12/12 渡辺さん）。比べられなかった日があれば used < of（画面は範囲を添える）。
 */
export function standoutsOf(rows: readonly (WeatherRow | null)[], days: readonly string[]): Standout[] {
  const shown = (v: number) => formatNumber(v, 1);
  const pick = (label: string, score: (r: WeatherRow, i: number) => number | null, best: "max" | "min", fmt: (v: number) => string, can: (i: number) => boolean = () => true): Standout => {
    const xs = rows.flatMap((r, i) => {
      const s = r && can(i) ? score(r, i) : null;
      return s == null ? [] : [{ i, s }];
    });
    const of = days.filter((_, i) => can(i)).length;
    if (!xs.length) return { label, p: null, fmt, used: 0, of };
    let top = xs[0];
    for (const x of xs) if (best === "max" ? x.s > top.s : x.s < top.s) top = x;
    const dates = xs.filter((x) => shown(x.s) === shown(top.s)).map((x) => days[x.i]);
    return { label, p: { dates, v: top.s }, fmt, used: xs.length, of };
  };
  const nv = (r: WeatherRow | null, k: string) => (r == null || isInsufficient(r, k) ? null : num(r[k]));
  const prevIn = (i: number) => i > 0 && days[i - 1] === addDays(days[i], -1);
  return [
    pick("いちばん暑い日", (r) => nv(r, "max"), "max", (v) => `最高 ${formatNumber(v, 1)}℃`),
    pick("いちばん寒い日", (r) => nv(r, "min"), "min", (v) => `最低 ${formatNumber(v, 1)}℃`),
    pick("寒暖差がいちばん大きい日", (r) => dayRangeOf(nv(r, "max"), nv(r, "min")), "max", (v) => `${formatNumber(v, 1)}℃`),
    pick("前の日からいちばん変わった日", (r, i) => (nv(r, "max") != null && nv(rows[i - 1], "max") != null ? Math.abs(nv(r, "max")! - nv(rows[i - 1], "max")!) : null), "max", (v) => `最高が ${formatNumber(v, 1)}℃ 変化`, prevIn),
    pick("雨がいちばん多い日", (r) => nv(r, "rain"), "max", (v) => `${formatNumber(v, 1)}mm`),
  ];
}

/**
 * 目立った日の 1 行。同じ値の日は「11/3・11/15」、3 日以上は「11/3 など 3日」。比べられなかった日があれば「取れた 28日の中で」を添える
 * （継-1：欠けがあるのに範囲なしで「いちばん」と言わない）。選べなければ空。
 */
export function standoutText(s: Standout, md: (d: string) => string): string {
  if (!s.p) return "";
  const ds = s.p.dates;
  const when = ds.length <= 2 ? ds.map(md).join("・") : `${md(ds[0])} など ${ds.length}日`;
  const scope = s.used < s.of ? `、${s.label.startsWith("前の日") ? "前の日と比べられた" : "取れた"} ${s.used}日の中で` : "";
  return `${s.label}は ${when}（${s.fmt(s.p.v)}${scope}）。`;
}

/** AI に渡す目立った日：比べるはずの日が全部そろい、1 日に決まるときだけ（下限や「など」を事実として渡さない）。 */
export const standoutWire = (s: Standout | undefined): { date: string; v: number } | undefined =>
  s?.p && s.used === s.of && s.p.dates.length === 1 ? { date: s.p.dates[0], v: s.p.v } : undefined;
