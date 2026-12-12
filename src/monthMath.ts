// 月の概要の平均・合計の部品（空なら null）。src/ui/MonthReview.tsx から移した（12/12、移すだけ：曜日の値 src/monthWeek.ts と分け合うため）。
// 期間の平均・合計は集計の入口（shared/wpe/public.ts の aggregateOf）で出す。ここに残るのは入口へ移す前の所（P6・P7）が使う分。
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const sum = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) : null);
