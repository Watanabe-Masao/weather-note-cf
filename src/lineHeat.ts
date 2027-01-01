// 並べるの「時刻ごと」の図（src/ui/chart/LineHeat.tsx）の、色の段と出す時刻。描き方ではない決まりだけをここに置く。

export interface HeatScale {
  lo: number;
  hi: number;
  /** 0 からの量か（0 は「無い」の地の色にする）。 */
  zero: boolean;
}
/** 段の数（HeatGrid と同じ）。 */
const STEPS = 5;

/** 目盛りの端：量は 0 から、気温・気圧などは並べた中のいちばん低い値から。上限が決まっている量（日照の 1 時間など）はそこまで。値が無ければ null。 */
export function heatScale(values: readonly (number | null)[], zero: boolean, top?: number): HeatScale | null {
  const vs = values.filter((v): v is number => v != null);
  if (!vs.length) return null;
  return { lo: zero ? 0 : Math.min(...vs), hi: top ?? Math.max(...vs), zero };
}

/** 1 つの値の段：1（薄い）〜5（濃い）。0 からの量の 0 は 0（地の色）。 */
export function heatLevel(v: number, s: HeatScale | null): number {
  if (!s || (s.zero && v <= 0)) return 0;
  if (s.hi <= s.lo) return 1;
  return Math.min(STEPS, 1 + Math.floor(((v - s.lo) / (s.hi - s.lo)) * STEPS));
}

/**
 * 列の字：毎年の並び（同じ日付・同じ曜日）と、月日が全部同じ並びは年。ほかは月日（年をまたぐ毎日・毎週の並びで、どの列も同じ年になるのを防ぐ）。
 */
export function heatColumns(slots: readonly { date: string | null; year: number }[], yearly: boolean): string[] {
  const byYear = yearly || (slots.length > 1 && new Set(slots.map((s) => s.date?.slice(5))).size === 1);
  return slots.map((s) => (byYear ? `’${String(s.year).slice(2)}` : s.date ? `${+s.date.slice(5, 7)}/${+s.date.slice(8)}` : "なし"));
}

/** 出す時刻（1〜24）。日の光の項目は、どれかの日に光のあった時刻の間だけ（夜の行は空になるので出さない）。 */
export function heatHours(days: readonly (readonly (number | null)[] | null)[], daylight: boolean): number[] {
  const all = Array.from({ length: 24 }, (_, i) => i + 1);
  if (!daylight) return all;
  const lit = all.filter((h) => days.some((d) => (d?.[h - 1] ?? 0) > 0));
  return lit.length ? all.filter((h) => h >= lit[0]! && h <= lit.at(-1)!) : all.slice(5, 19);
}
