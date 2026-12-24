// 重さ：1 mm 以上の雨が無い日の続きの札に出すかの線（2026-12-24、言葉の層 shared/words/rainDry.ts から移した。移すだけで、出す・出さないは変わらない）。
// 1〜2 日の続きは「おととい降った」と同じ話なので、札にしない（言葉そのものは成り立つ）。
import type { StreakInput } from "../claims/rainDry";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（見せ方が読むのはこれだけ）。 */
export interface RainDryWeight {
  /** 確かめた続きの日数が線（rainDry.card）以上：札に出してよい。範囲・少なくともは下の端で照らす。 */
  card: boolean;
}
/** 主張から、段の名前を決める。 */
export const rainDryWeightOf = (i: StreakInput): RainDryWeight => {
  const n = i.finding.claim.n;
  return { card: typeof n === "number" && n >= WEIGHT_LINES["rainDry.card"].value.days };
};
