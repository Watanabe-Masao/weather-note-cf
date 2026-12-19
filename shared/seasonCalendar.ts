// 季節の暦（気象庁の区切り）：季節の名前・その日を含む季節・季節の月日の並び・その日の前の日までの期間。
// 暦だけで、気象の値も演算も読まない（12/18 外部審査 R7-01：言葉の層（shared/words）と主張（shared/claims）がここを読み、WPE の演算に届かない）。
// 何も付けない「冬」「今冬」はいつもこの季節。暦の季節（二十四節気、立春・立夏・立秋・立冬で区切る）は shared/koyomiSeason.ts で、言葉には「暦の上では」を付ける（12/19）。
// 季節の歩み（shared/seasonWalk.ts）はここから読み直して出す（前からの import はそのまま使える）。
import { addDays } from "./dates";

export type SeasonName = "冬" | "春" | "夏" | "秋";

/** その日を含む季節（気象庁の区切り）。start は季節の最初の日、startYear は始まりの年。 */
export function seasonOf(date: string): { name: SeasonName; startYear: number; startMonth: 12 | 3 | 6 | 9 } {
  const y = +date.slice(0, 4);
  const m = +date.slice(5, 7);
  if (m === 12) return { name: "冬", startYear: y, startMonth: 12 };
  if (m <= 2) return { name: "冬", startYear: y - 1, startMonth: 12 };
  if (m <= 5) return { name: "春", startYear: y, startMonth: 3 };
  if (m <= 8) return { name: "夏", startYear: y, startMonth: 6 };
  return { name: "秋", startYear: y, startMonth: 9 };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * その日を含む季節の、その日の前の日までの期間（frame、to は含まない。WPE の期間の入口と同じ形）。「今冬のいちばん低い最低気温」の期間
 * （shared/claims/periodLow.ts）と、その言葉の照らし（shared/words/minLow.ts）が同じ正本を読む（12/18 外部審査 R6-06：言葉が集計の入口を読まない）。
 * 季節の初めの日は from と to が同じ（空）。
 */
export function seasonSoFarFrame(date: string): { from: string; to: string } {
  const s = seasonOf(date);
  return { from: `${s.startYear}-${pad(s.startMonth)}-01`, to: date };
}

/** 季節の月日の並び（冬は 2/29 の枠を入れる）。 */
export function seasonGrid(startMonth: 12 | 3 | 6 | 9): string[] {
  const months = startMonth === 12 ? [12, 1, 2] : [startMonth, startMonth + 1, startMonth + 2];
  const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const out: string[] = [];
  for (const m of months) for (let d = 1; d <= days[m - 1]; d++) out.push(`${pad(m)}-${pad(d)}`);
  return out;
}

/** 季節の始まりの年と月日から、その年の日付（無い 2/29 は null）。 */
export function dateIn(startYear: number, startMonth: 12 | 3 | 6 | 9, md: string): string | null {
  const m = +md.slice(0, 2);
  const y = startMonth === 12 && m <= 2 ? startYear + 1 : startYear;
  const d = `${y}-${md}`;
  if (md === "02-29") return addDays(`${y}-02-28`, 1) === d ? d : null;
  return d;
}
