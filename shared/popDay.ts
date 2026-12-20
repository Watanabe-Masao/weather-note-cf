// 6 時間ごとの降水確率の、いちばん大きい値を出す計算の部品（WPE M6 Phase 7 P2：移すだけ）。
// これは「1 日の降水確率」そのものではない（12/20 外部再審査 FC-02）：どの時間帯がそろっているか・0〜100 の範囲か・
// 週間の日の確率との違いは、ここでは見ない。値の意味と比べてよいかは shared/forecastCompare.ts（値の札）が持つ。
// 気象庁の府県予報（VPFD51）は日の降水確率を出さず、6 時間ごとに出す。表の 1 マス・予報の行・発表の比べの 1 日の値は、
// その日のいちばん大きい値にする（気象庁の週間予報の日の降水確率と同じ向きの読み方）。呼ぶのは次の 3 つ：
//   src/data/official.ts の overlayOfficial（予報の行）、src/ui/forecastHistory/IssueWeek.tsx の popMax（表のマス）、
//   shared/forecastTypes.ts の前日の発表の比べ（leadForecasts）。

/**
 * 枠の並びから、値のいちばん大きい枠とその位置。値の無い枠（null・値でない・有限でない）は飛ばす。同点は先の枠。
 * 値のある枠が 1 つも無ければ null。
 */
export function popDayMax<T>(slots: readonly (T | null | undefined)[], value: (slot: T) => number | null | undefined): { slot: T; v: number; at: number } | null {
  let best: { slot: T; v: number; at: number } | null = null;
  slots.forEach((slot, at) => {
    if (slot == null) return;
    const v = value(slot);
    if (typeof v !== "number" || !Number.isFinite(v)) return;
    if (best == null || v > best.v) best = { slot, v, at };
  });
  return best;
}
