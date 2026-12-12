// 月の概要の試し（AI のふりかえり）に渡す数（ReviewWire）を組み立てる。src/ui/MonthReview.tsx から移した（12/13 段1 の完了審査 U-01・Y9：
// 部品の中にあると、下限や前年の組を取り違えても文にする側（factsText）の試験は通る。関数にして固定の入力で確かめる）。移すだけ。
import type { ReviewWire } from "../shared/reviewText";
import type { MonthStats, Pairs, StatKey } from "./ui/MonthReview";
import { type Standout, standoutWire } from "./monthReport";

/** 差・言葉・AI に使う値（下限・札のある平均なら null）。 */
export const cmpOf = (s: MonthStats, k: StatKey): number | null => (s.q[k]?.lower || s.q[k]?.over ? null : (s[k] as number | null));

/** 月の数（a：今月、b：前年同曜日、pr：組でそろえた差、recent：ここ5年）から、AI に渡す数を作る。今月の平均気温が無い・日が無いときは null。 */
export function reviewWireOf({ month, sel, a, b, pr, recent, standouts }: { month: string; sel: readonly string[]; a: MonthStats; b: MonthStats; pr: Pairs; recent: ReviewWire["recent"] | undefined; standouts: readonly Standout[] }): ReviewWire | null {
  const ca = (k: StatKey) => cmpOf(a, k);
  const cb = (k: StatKey) => cmpOf(b, k);
  // AI のふりかえりの試作に渡す数字（文は渡さない、shared/reviewText.ts）。記録が1日も無ければ渡さない。
  const dayOf = (label: string) => standoutWire(standouts.find((s) => s.label === label));
  // AI に渡す数字（P5c-2b、集計の契約 2-5）：印を付けて渡す。下限は lower（事実の文は「少なくとも」）、欠けた日を除いた平均は
  // used・of、前年との比べは組でそろえた値（pair）。札のある平均と下限 0 は渡さない。前年の値そのもの（prev）は渡さない。
  const pairW = (k: StatKey) => {
    const p = pr[k];
    return p ? { pair: { a: p.a, b: p.b, days: p.pairs, of: p.expected } } : {};
  };
  const est = (k: StatKey) => (a.q[k]?.est ? { used: a.q[k]!.est!.used, of: a.q[k]!.est!.expected } : {});
  const meanW = (k: "temp" | "max" | "min") => (a[k] == null || a.q[k]?.over ? undefined : { v: a[k] as number, ...est(k), ...pairW(k) });
  const totalW = (k: "rain" | "sun") => (a[k] == null || (a.q[k]?.lower && a[k] === 0) ? undefined : { v: a[k] as number, ...(a.q[k]?.lower ? { lower: true as const } : {}), ...pairW(k) });
  const rainW = totalW("rain");
  return (
    meanW("temp") == null || !sel.length
      ? null
      : {
          month,
          days: a.rows.filter(Boolean).length,
          upTo: sel[sel.length - 1],
          temp: meanW("temp"),
          max: meanW("max"),
          min: meanW("min"),
          rain: rainW && { ...rainW, ...(a.q.rainDays?.lower ? (a.rainDays > 0 ? { days: a.rainDays, daysLower: true as const } : {}) : { days: a.rainDays }), ...(cb("rainDays") != null ? { prevDays: b.rainDays } : {}) },
          sun: totalW("sun"),
          recent,
          // 夏日・真夏日は下限なら渡さない（0 と取り違えない。事実の文は 1 日以上のときだけ）。
          ...(ca("hot25") != null ? { hot25: a.hot25 } : {}),
          ...(ca("hot30") != null ? { hot30: a.hot30 } : {}),
          // 冬日も、そろったときだけ渡す（M-03：欠けた日を「冬日でない」と数えない）。
          ...(a.whole.frost ? { frost: a.frost } : {}),
          // 目立った日は、そろって 1 日に決まるときだけ（12/12 意味修正）。
          hottest: dayOf("いちばん暑い日"),
          coldest: dayOf("いちばん寒い日"),
          wettest: dayOf("雨がいちばん多い日"),
        }
  );
}
