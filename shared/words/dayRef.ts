// 言葉：日の呼び方（今日・前日・先週の金曜 など）と、対象と比較の見出し、比べる日が無いわけ。状態（shared/claims/dayRef.ts）の名前から選ぶだけ。
// 文につなぐ所・読み上げの名前（aria-label）が受けるので、文字で返す。
import type { CompareGap, DayRel, PartnerRef } from "../claims/dayRef";

const REL: Readonly<Record<DayRel, string>> = { today: "今日", yesterday: "昨日", tomorrow: "明日" };
export const dayRelText = (r: DayRel): string => REL[r];
/** 見ている日の呼び方：今日・明日・昨日、それ以外は「対象日」。 */
export const dayRoleText = (r: DayRel | null): string => (r ? REL[r] : "対象日");

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;
export const weekdayText = (n: number): string => WEEKDAYS[n]!;

export function partnerText({ who, fromToday, weekday, forecast }: PartnerRef): string {
  const base = who === "prev" ? (fromToday ? "昨日" : "前日") : who === "next" ? (fromToday ? "明日" : "翌日") : `${fromToday ? "先週" : "前週"}の${weekdayText(weekday)}曜`;
  return forecast ? `${base}（予報）` : base;
}

export function compareGapText(g: CompareGap): string {
  switch (g.kind) {
    case "noLeapDay":
      return "前年に同じ日（2月29日）がありません";
    case "noDay":
      return "比較日がありません";
    case "nextWeek":
      return "1週後の予報がまだありません";
    case "noForecast":
      return `${g.month}/${g.day}の予報はまだありません`;
    case "beforeRecords":
      return "1977年より前の記録はありません";
  }
}

/** 読み取りの欄・日付の札の見出しと、読み上げの名前。日付や年は、画面に出ている物をそのまま受け取る。 */
export const SIDE_HEAD = { target: "対象", other: "比較", diff: "差" } as const;
export const sideLabel = (side: "target" | "other", date: string): string => `${SIDE_HEAD[side]} ${date}`;
export const sideDayLabel = (side: "target" | "other", year: string): string => `${SIDE_HEAD[side]}日 ${year}`;
/** 差の行の見出し：行が 1 つなら「差」、いくつもあれば「最高差」。 */
export const diffHead = (row: string | null): string => (row === null ? "差" : `${row}差`);
/** 横になぞっている間の手がかり。 */
export const swipeText = (s: "ready" | "next" | "prev"): string => (s === "ready" ? "離すと移動" : s === "next" ? "次の日" : "前の日");
