// 時間帯で絞った日の値にしなかったわけ：名前（端末の src/bandRow.ts bandDayOf が決める）と、主張に残す説明の文（画面には出さない）。

/** 1 つの時刻のわけ：同じ時刻の行が 2 つ・予定の時刻に行が無い・資料不足・値が無い。 */
export type BandHourWhy = "twice" | "noRow" | "insufficient" | "noValue";
/** 1 日のわけ：時間ごとの記録を取れなかった・まだ無い・無い・予定の時刻が欠けた（どの時刻かは hours）。 */
export type BandDayWhy = "failed" | "notYet" | "noHours" | "gap";

export interface BandMiss {
  why: BandDayWhy;
  hours?: readonly { hour: number; why: BandHourWhy }[];
}

const HOUR_WHY: Readonly<Record<BandHourWhy, string>> = { twice: "同じ時刻が2つ", noRow: "予定の時刻に行が無い", insufficient: "資料不足", noValue: "値が無い" };
const DAY_WHY: Readonly<Record<BandDayWhy, string>> = { failed: "時間ごとの記録を取れなかった", notYet: "時間ごとの記録がまだ無い", noHours: "時間ごとの記録が無い", gap: "予定の時刻が欠けた" };

/** 外した日のわけの説明（演算の採否のわけと並べて、主張の conds.excluded に残す）。 */
export const bandMissWhy = (m: BandMiss): string => (m.hours?.length ? `${DAY_WHY[m.why]}（${m.hours.map((h) => `${h.hour}時：${HOUR_WHY[h.why]}`).join("・")}）` : DAY_WHY[m.why]);
