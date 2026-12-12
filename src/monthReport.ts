// 月の概要のレポートの部品（src/ui/MonthReview.tsx から移した、12/12 段1 月年 rd-1c、移すだけ）。
import { isInsufficient } from "../shared/availability";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { num } from "./design/format";

/** 目立った日の 1 つ：名前、選んだ日（無ければ null）と値、値の書き方。 */
export interface Standout {
  label: string;
  p: { date: string; v: number } | null;
  fmt: (v: number) => string;
}

/**
 * 目立った日（いちばん暑い・寒い・寒暖差・前の日からの変化・雨）。rows は days と同じ数・同じ順の日の行。
 * 資料不足の値では選ばない（DS-10、ui-9）。
 */
export function standoutsOf(rows: readonly (WeatherRow | null)[], days: readonly string[]): Standout[] {
  const pick = (score: (r: WeatherRow, i: number) => number | null, best: "max" | "min") => {
    let at = -1;
    let v: number | null = null;
    rows.forEach((r, i) => {
      if (!r) return;
      const s = score(r, i);
      if (s == null) return;
      if (v == null || (best === "max" ? s > v : s < v)) {
        v = s;
        at = i;
      }
    });
    return at < 0 ? null : { date: days[at], v: v! };
  };
  const nv = (r: WeatherRow, k: string) => (isInsufficient(r, k) ? null : num(r[k]));
  return [
    { label: "いちばん暑い日", p: pick((r) => nv(r, "max"), "max"), fmt: (v: number) => `最高 ${formatNumber(v, 1)}℃` },
    { label: "いちばん寒い日", p: pick((r) => nv(r, "min"), "min"), fmt: (v: number) => `最低 ${formatNumber(v, 1)}℃` },
    { label: "寒暖差がいちばん大きい日", p: pick((r) => (nv(r, "max") != null && nv(r, "min") != null ? nv(r, "max")! - nv(r, "min")! : null), "max"), fmt: (v: number) => `${formatNumber(v, 1)}℃` },
    {
      label: "前の日からいちばん変わった日",
      p: pick((r, i) => (i > 0 && rows[i - 1] && nv(r, "max") != null && nv(rows[i - 1]!, "max") != null ? Math.abs(nv(r, "max")! - nv(rows[i - 1]!, "max")!) : null), "max"),
      fmt: (v: number) => `最高が ${formatNumber(v, 1)}℃ 変化`,
    },
    { label: "雨がいちばん多い日", p: pick((r) => nv(r, "rain"), "max"), fmt: (v: number) => `${formatNumber(v, 1)}mm` },
  ];
}
