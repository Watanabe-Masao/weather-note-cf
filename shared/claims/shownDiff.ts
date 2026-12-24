// 画面に見せる 2 つの値の差の状態（a − b）。比べのグラフ・まとめ・日ごとの札・今日の札・時刻ごとの読み取りが、同じ 1 か所で決める（12/12 R-01 の続き）。
// 符号・矢印・「以上」などの文字は持たない。文字にするのは言葉の層（shared/words/shownDiff.ts）。
// - 差は、それぞれを見せる桁に丸めてから引く（数と単位の正本 N9）：22.14 と 21.36 は 22.1 と 21.4 の差。
// - 上限のある値（視程の 20 km。cap 以上は「それ以上」の下の端、12/4 レビュー）：
//     どちらも上限 → 差は分からない。片方だけ → 下の端どうしの差を見せる桁で切り捨て（20 km以上と 12.04 km は少なくとも 7.9。切り捨ての前に丸めない）。
//     切り捨てて 0 以下（20 km以上と 19.97 km）→ 向きだけ分かる。上限かは丸める前の値で見る（19.97 は上限ではない）。
// - 資料不足（「]」）の値からは差を作らない（DS-10）。観測の方法が違う日どうしは比べない（shared/availability.ts comparable）。
import { roundJma } from "../numbers";

export type DiffWay = "more" | "less";
export type ShownDiff =
  /** 差を書かない：どちらかの値が無い・資料不足。 */
  | { kind: "none" }
  /** 観測の方法が違う日どうし。 */
  | { kind: "apart" }
  /** どちらも上限。 */
  | { kind: "bothCapped" }
  | { kind: "same"; digits: number }
  | { kind: "differs"; way: DiffWay; by: number; digits: number }
  /** 片方が上限：少なくとも by。 */
  | { kind: "atLeast"; way: DiffWay; by: number; digits: number }
  /** 片方が上限で、見せる桁では大きさを言えない。 */
  | { kind: "wayOnly"; way: DiffWay };

export interface ShownDiffOptions {
  /** 項目の上限（そこで止まる値）。 */
  cap?: number;
  apart?: boolean;
  insufficient?: boolean;
}

const known = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function pairDiffState(a: unknown, b: unknown, digits: number, { cap, apart = false, insufficient = false }: ShownDiffOptions = {}): ShownDiff {
  if (insufficient || !known(a) || !known(b)) return { kind: "none" };
  if (apart) return { kind: "apart" };
  if (cap != null && (a >= cap || b >= cap)) {
    if (a >= cap && b >= cap) return { kind: "bothCapped" };
    const way = a >= cap ? "more" : "less";
    const k = 10 ** digits;
    const least = Math.floor((a >= cap ? cap - b : cap - a) * k + 1e-9) / k;
    return least <= 0 ? { kind: "wayOnly", way } : { kind: "atLeast", way, by: least, digits };
  }
  const d = roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  return d === 0 ? { kind: "same", digits } : { kind: "differs", way: d > 0 ? "more" : "less", by: Math.abs(d), digits };
}
