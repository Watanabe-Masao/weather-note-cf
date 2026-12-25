// 状態：時間ごとの値のうち、いちばん高い時間（同じ値なら早い方）。値のある時間が無ければ null。過ぎた日・先の日の画面が、初めに指す時間に使う。
export function topHourOf(points: readonly { hour: number; v: number | null }[]): number | null {
  let best: { hour: number; v: number } | null = null;
  for (const { hour, v } of points) if (v != null && (best == null || v > best.v)) best = { hour, v };
  return best?.hour ?? null;
}
