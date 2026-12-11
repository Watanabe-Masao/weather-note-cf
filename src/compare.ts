// Comparison dates and the arithmetic behind the date strips. Pure functions, tested in test/data/compare.test.ts.

import { addDays, FIRST_DAY } from "../shared/dates";
import { prevYearCompare } from "../shared/prevYear";

export type CompareMode = "sameDate" | "sameWeekday" | "yesterday" | "lastWeek" | "nextWeek" | "custom";

/** 比べ方の名前（11/29 渡辺さん：お店でふだん使う言葉に。前は 前年同日・前年同曜日・前日・前週・翌週・カスタム）。 */
export const COMPARE_MODES: { mode: CompareMode; label: string }[] = [
  { mode: "sameDate", label: "前年の同じ日付" },
  { mode: "sameWeekday", label: "前年の同じ曜日" },
  { mode: "yesterday", label: "1日前" },
  { mode: "lastWeek", label: "1週前の同じ曜日" },
  { mode: "nextWeek", label: "1週後の同じ曜日" },
  { mode: "custom", label: "日付を選ぶ" },
];

/** 見ている日の呼び方（表の見出し・グラフの列の頭）：今日・明日・昨日、それ以外は「対象日」。 */
export function dayRole(target: string, today: string): string {
  if (target === today) return "今日";
  if (target === addDays(today, 1)) return "明日";
  if (target === addDays(today, -1)) return "昨日";
  return "対象日";
}

/**
 * 差の 1 文で比べる相手の呼び方（11/29）：今日を基準にするときは「昨日・先週」、ほかの日を基準にするときは
 * 「1日前・1週前」。前年は「前年」。日付を選んだときは null（文では日付で言う）。
 */
export function compareNoun(mode: CompareMode, target: string, today: string): string | null {
  const now = target === today;
  switch (mode) {
    case "sameDate":
    case "sameWeekday":
      return "前年";
    case "yesterday":
      return now ? "昨日" : "1日前";
    case "lastWeek":
      return now ? "先週" : "1週前";
    case "nextWeek":
      return now ? "来週" : "1週後";
    default:
      return null;
  }
}

const DAY_MS = 86_400_000;
const toTime = (d: string) => Date.parse(d + "T00:00:00Z");
export const diffDays = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY_MS);

/** The comparison day for `target`. Null when the mode has no such day (29 February a year earlier). */
export function matchDate(target: string, mode: CompareMode, customOffset = 0): string | null {
  switch (mode) {
    case "yesterday":
      return addDays(target, -1);
    case "lastWeek":
      return addDays(target, -7);
    case "nextWeek":
      return addDays(target, 7);
    case "custom":
      return addDays(target, customOffset);
    case "sameDate":
    case "sameWeekday":
      // 前年の対応は shared/prevYear.ts の 1 か所で決める（全体レビュー L-01）。
      return prevYearCompare(target, mode);
  }
}

/** The preset (not カスタム) that gives `compare` for `target`, if any. */
export function presetOf(target: string, compare: string | null): CompareMode | null {
  if (!compare) return null;
  for (const { mode } of COMPARE_MODES) if (mode !== "custom" && matchDate(target, mode) === compare) return mode;
  return null;
}

/** The offset (in days) that keeps a pair fixed when switching to custom. */
export const offsetOf = (target: string, compare: string) => diffDays(target, compare);

/** Range for the target day so that its comparison day also stays between 1977 and the last forecast day. */
export function targetBounds(mode: CompareMode, customOffset: number, last: string): { min: string; max: string } {
  const offset =
    mode === "custom" ? customOffset : mode === "yesterday" ? -1 : mode === "lastWeek" ? -7 : mode === "nextWeek" ? 7 : -366;
  const min = offset < 0 ? addDays(FIRST_DAY, -offset) : FIRST_DAY;
  const max = offset > 0 ? addDays(last, -offset) : last;
  return { min, max };
}

/**
 * 比較日が無い・まだ無いときの理由（2026-11-24 渡辺さん：対象日は比較のしかたに合わせて動かさない。
 * 比較できないときは、比較側にその理由を出す）。比較できるときは null。
 */
export function compareGap(compare: string | null, mode: CompareMode, last: string): string | null {
  if (compare == null) return mode === "sameDate" || mode === "sameWeekday" ? "前年に同じ日（2月29日）がありません" : "比較日がありません";
  if (compare > last) return mode === "nextWeek" ? "1週後の予報がまだありません" : `${+compare.slice(5, 7)}/${+compare.slice(8, 10)}の予報はまだありません`;
  if (compare < FIRST_DAY) return "1977年より前の記録はありません";
  return null;
}

export const clampDay = (d: string, min: string, max: string) => (d < min ? min : d > max ? max : d);

// ---- drum strip arithmetic ------------------------------------------------------------------

export const COLUMNS = 7;
/** Days rendered either side of the centre; the window moves when the centre nears an edge. */
export const WINDOW_RADIUS = 60;
const REWINDOW_MARGIN = 20;

/** The run of days the strip renders, clamped to the allowed range. */
export function stripWindow(center: string, min: string, max: string): { start: string; end: string } {
  const start = clampDay(addDays(center, -WINDOW_RADIUS), min, max);
  const end = clampDay(addDays(center, WINDOW_RADIUS), min, max);
  return { start, end };
}

/** True when the centre has drifted close enough to an edge that the window should move. */
export function needsRewindow(center: string, win: { start: string; end: string }, min: string, max: string): boolean {
  const nearStart = diffDays(win.start, center) < REWINDOW_MARGIN && win.start > min;
  const nearEnd = diffDays(center, win.end) < REWINDOW_MARGIN && win.end < max;
  return nearStart || nearEnd;
}

/** Column index under the centre for a scroll position (padding of three columns either side). */
export const centerIndex = (scrollLeft: number, columnWidth: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.round(scrollLeft / columnWidth)));

/** Scroll position that puts column `index` in the centre. */
export const scrollFor = (index: number, columnWidth: number) => index * columnWidth;

// ---- long press on ◀ ▶ ---------------------------------------------------------------------

export const WEEK_STEP_PX = 40;
export const WEEK_DEAD_ZONE_PX = 12;
export const MAX_WEEKS = 52;

/**
 * Weeks to jump while long-pressing ◀ or ▶. Slide down (away from the screen edge, the main way)
 * or sideways in the arrow's direction: every WEEK_STEP_PX adds a week. Sliding back up or the
 * other way past the dead zone gives 0, "cancel".
 */
export function weekSteps(dx: number, dy: number, direction: -1 | 1): number {
  const distance = Math.max(dy, direction * dx);
  if (distance < WEEK_DEAD_ZONE_PX) return Math.min(dy, direction * dx) < -WEEK_DEAD_ZONE_PX ? 0 : 1;
  return Math.min(MAX_WEEKS, 1 + Math.floor((distance - WEEK_DEAD_ZONE_PX) / WEEK_STEP_PX));
}

/**
 * 比べ方を替えたあとの見え方（決まり 17、外の審査 R-04、11/24 渡辺さん）：**対象日は動かさない**。
 * カスタムへ替えるときは、いま見えている比較日の間隔を引き継ぐ（前の古いカスタムの間隔は使わない）。
 * 新しい比べ方で比較日が決まらない（翌週の予報が無いなど）ときは、比較日は前のまま残し、理由は compareGap が出す。
 */
export function switchMode<V extends { target: string; linked: boolean; mode: CompareMode; offset: number; compare: string }>(v: V, mode: CompareMode): V {
  const shown = v.linked ? (matchDate(v.target, v.mode, v.offset) ?? v.compare) : v.compare;
  const offset = mode === "custom" ? offsetOf(v.target, shown) : v.offset;
  const compare = matchDate(v.target, mode, offset) ?? v.compare;
  return { ...v, mode, offset, compare };
}
