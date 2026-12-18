// 0 時の締めの前の速報の最高・最低か（worker/src/amedas.ts aggregateRecentDay：締めの観測の極値が無く、10 分ごとの観測から作った値。品質 partial）。
// 最高は下限、最低は上限で、確定の値として差・順位に使わない（12/16 外部の点検 S2）。気象庁の表の「)」（準正常値）は入れない（出どころが JMA-recent のときだけ）。
// 正本はここ 1 か所（12/18 外部レビュー R4-01 の恒久：主張の側 shared/claims/day.ts と、WPE の日の系列 shared/wpe/series.ts の両方が読む）。
// 品質（partial）と値の保証（下限・上限）は別の物：品質は値の出来、保証はその値が本当の値のどちら側にあるか（12/18 渡辺さん）。
import type { WeatherRow } from "./types";

/**
 * 締めの前の速報の値の保証（本当の値に対して、この値がどちら側か）：最高は下限 lower（本当の最高はこれ以上）、最低は上限 upper（これ以下）。
 * 速報でなければ null。計器の止め（視程の約 20km：打ち切り bound）とは別の物（打ち切りは取得の仕様が決め、こちらは日の締めの前か後か）。
 */
export const closingLimit = (row: Pick<WeatherRow, "provider" | "quality"> | null | undefined, item: string): "lower" | "upper" | null =>
  (item === "max" || item === "min") && row?.provider === "JMA-recent" && row?.quality?.[item] === "partial" ? (item === "max" ? "lower" : "upper") : null;

/** 締めの前の速報の最高・最低か（主張の側 shared/claims/day.ts が読む）。 */
export const closingPending = (row: Pick<WeatherRow, "provider" | "quality"> | null | undefined, item: string): boolean => closingLimit(row, item) != null;
