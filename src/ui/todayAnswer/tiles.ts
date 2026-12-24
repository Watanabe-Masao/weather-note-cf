// 今日のページの図のものさし（12/19 渡辺さん「物差しを入れて欲しい」）。札の文・数・矢印は言葉の層（shared/words/todayPair.ts）が作る。
/** 点の目盛りの端（描画の範囲）：値の小さい方−pad から大きい方＋pad。0 から始める量（降水）は from0。値が無ければ null。 */
export function axisOf(values: readonly (number | null)[], pad: number, from0 = false): { lo: number; hi: number } | null {
  const v = values.filter((x): x is number => x != null);
  if (!v.length) return null;
  const hi = Math.max(...v);
  return from0 ? { lo: 0, hi: Math.max(hi, 1) * (1 + pad) } : { lo: Math.min(...v) - pad, hi: hi + pad };
}
