// WPE の演算の決まった fixture（外部レビュー 12/1 ER-06・ER-15）：正常・欠測・資料不足・境目ちょうど・打ち切り・足りない・準正常。
// 結果の記録（op-golden.json）と、画面と Worker の一致の試験が使う。値を変えたら golden を作り直す（結果が変わったことになる）。
import type { Op } from "../../shared/wpe/op";
import type { Series, Val } from "../../shared/wpe/types";
import { type Bound, varOf } from "../../shared/wpe/vars";

const v = (x: number, q: "normal" | "partial" | "insufficient" = "normal", bound?: Bound): Val => ({ v: x, unit: "", q, src: "JMA", ...(bound ? { bound } : {}) });

export const FIXTURES: Record<string, Val[]> = {
  正常: [v(12.3), v(15.1), v(9.8), v(11), v(14.4)],
  欠測: [v(12.3), { none: "absent" }, v(9.8), { none: "absent" }, v(14.4)],
  資料不足: [v(12.3), v(30, "insufficient"), v(9.8), v(11), v(14.4)],
  境目ちょうど: [v(15.1), v(15.1), v(15.1), v(9.8)],
  打ち切り: [v(20, "normal", "atLeast"), v(20, "normal", "atLeast"), v(8), v(11)],
  足りない: [v(12.3), { none: "absent" }, { none: "absent" }, { none: "absent" }],
  準正常: [v(12.3, "partial"), v(15.1), v(9.8, "partial"), v(11)],
};

/**
 * 演算ごとに足す事例（R4-14）：共通の事例だけでは答えが 1 通りしか出ない演算に、意味のある答え（例：続いた日が 1 日以上）を記録させる。
 * 鍵は演算の id（版なし）。ここに事例を足すと、その演算の golden に行が増える。前からある行が一切変わらなければ、版を保って記録し直せる
 * （npm run wpe-map が前の行との一致を確かめる）。共通の FIXTURES は全部の演算に効くので、ここには入れない。
 */
export const OP_FIXTURES: Record<string, Record<string, Val[]>> = {
  // 雨の日の閾値は 1。○＝1 未満、×＝1 以上、?＝欠け
  "agg.streak": {
    "続き ×○○○": [v(12.3), v(0.5), v(0), v(0.4)],
    "続き ×○?○": [v(12.3), v(0.5), { none: "absent" }, v(0.4)],
    "続き ○○○（頭まで）": [v(0.2), v(0), v(0.5), v(0.4)],
    "続き ×○資料不足": [v(12.3), v(0.5), v(0.3, "insufficient")],
  },
};

/** その演算で走らせる事例：共通の事例と、その演算だけの事例。 */
export const fixturesFor = (op: Pick<Op<string>, "id">): Record<string, Val[]> => ({ ...FIXTURES, ...(OP_FIXTURES[op.id] ?? {}) });

/** 演算が受け付ける変数ごとの、試す変数（"hour.*" は打ち切りの無い物とある物）。 */
export const varsFor = (op: Op<string>): string[] => op.needs.flatMap((n) => (n === "hour.*" ? ["hour.temp", "hour.visibility"] : [n]));

/** fixture の系列（単位は変数の登録から）。time＝続いた時刻の系列（演算の axis が time のとき）：t を ISO の時刻に。 */
export function seriesFor(varId: string, vals: Val[], axis?: "time"): Series {
  const def = varOf(varId)!;
  return {
    var: varId,
    key: varId.slice(varId.indexOf(".") + 1),
    unit: def.unit,
    grain: def.grain,
    // 続いた時刻の系列：時刻は区間の終わり（1時〜）、対象の期間は 0時から点の数の時間（第3回 R3-03・04）。
    ...(axis === "time" ? { frame: { from: "2026-11-10T00:00", to: `2026-11-10T${String(vals.length).padStart(2, "0")}:00` } } : {}),
    points: vals.map((val, i) => ({ t: def.grain === "1d" ? `2026-11-${String(10 + i)}` : axis === "time" ? `2026-11-10T${String(i + 1).padStart(2, "0")}:00` : String(i), val: "v" in val ? { ...val, unit: def.unit } : val })),
  };
}

/** fixture で走らせるときの上書き：窓の長さ（expected）を持つ演算だけ 4（fixture は 4〜5 点）。持たない演算には渡さない（R2-11 で知らない名前は断る）。 */
export const overFor = (op: Op<string>): Record<string, number> => ("expected" in op.params ? { expected: 4 } : {});
