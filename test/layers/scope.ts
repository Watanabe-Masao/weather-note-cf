// 層の決まりを当てる範囲（2026-12-23 渡辺さん「今日のページから進める。比べる・単日のページは例外、いずれ移行」「絵本・読みものは役割が違うので除外」）。
// フォルダの名前でなく、画面の入口から実行時の読み込みをたどって決める（別のフォルダに置いた札・間に 1 ファイル挟んだ札が抜けない）。
//   target   … 今日のページだけが読む
//   common   … 今日のページと、ほかのページが読む（今日のページに出るので決まりの対象。直すとほかのページにも響く）
//   except   … 比べる・日ごと・月と年の概要だけが読む（いずれ移行する例外）
//   outside  … 満月の絵本・読みもの・暦・七十二候だけが読む（対象外）
//   unlinked … どの入口からもたどれない（設定・管理、まだ画面につないでいない言葉）
import type { Graph } from "../structure/graph";

export type Scope = "target" | "common" | "except" | "outside" | "unlinked";
export const SCOPE_NAME: Record<Scope, string> = { target: "対象（今日だけ）", common: "対象（ほかのページと共通）", except: "いずれ移行する例外", outside: "対象外", unlinked: "画面につながっていない" };

const ui = (...names: string[]) => names.map((n) => `src/ui/${n}.tsx`);
export const ENTRIES = {
  today: ui("TodayPage"),
  except: ui("CompareBoard", "CompareSummary", "HourFace", "AirCompare", "LightTrend", "Chart", "DayDetail", "DaySummaryCard", "MonthReview", "YearReview"),
  outside: [...ui("MoonStory", "SeasonWalk"), "src/reading/ReadingSheet.tsx", "src/koyomi/KoyomiSheet.tsx"],
};
/** たどるのを止めるファイル。lazyScreens は全部の画面を後から読む入口、catalog は読みものの目次（冬至の札が題名と時間だけを読む）。 */
export const STOP = ["src/ui/lazyScreens.tsx", "src/reading/catalog.ts"];

function reach(g: Graph, start: string[]): Set<string> {
  const next = new Map<string, string[]>();
  for (const e of g.edges) if (e.kind === "runtime") (next.get(e.from) ?? next.set(e.from, []).get(e.from)!).push(e.to);
  const seen = new Set(start);
  const q = [...start];
  while (q.length) {
    const f = q.pop()!;
    if (STOP.includes(f)) continue;
    for (const t of next.get(f) ?? []) if (!seen.has(t)) (seen.add(t), q.push(t));
  }
  for (const s of STOP) seen.delete(s);
  return seen;
}

/** ファイル → 範囲。 */
export function scopeOf(g: Graph): (file: string) => Scope {
  const today = reach(g, ENTRIES.today);
  const except = reach(g, ENTRIES.except);
  const outside = reach(g, ENTRIES.outside);
  return (f) => (today.has(f) ? (except.has(f) || outside.has(f) ? "common" : "target") : except.has(f) ? "except" : outside.has(f) ? "outside" : "unlinked");
}
