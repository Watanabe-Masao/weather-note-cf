// 比較のまとめ（src/ui/CompareSummary.tsx）の「視程最小」の行：視程の上限（20 km で止まる＝「20 km以上」）を保って値と差を出す
// （外部レビュー第8回 R8-04）。判定は日のグラフの表と同じ tableCells（src/ui/chartDiff.ts、#758）で、上限は atLeastCapOf から。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { atLeastCapOf, summaryCells, tableCells } from "../../src/ui/chartDiff";

describe("比較のまとめの視程最小の行（上限を保つ）", () => {
  const cap = atLeastCapOf("visibility");

  it("上限は取得元の打ち切りの仕様から（20）", () => {
    expect(cap).toBe(20);
  });

  it("20以上／20以上：両方とも 20以上、差は分からない（前は 20.0／20.0、±0）", () => {
    expect(summaryCells("visibilityMin", 20, 20, 1)).toEqual({ a: "20以上", b: "20以上", diff: "不明" });
  });

  it("20以上／12：少なくとも 8.0 長い（前は 20.0／12.0、+8.0）", () => {
    expect(summaryCells("visibilityMin", 20, 12, 1)).toEqual({ a: "20以上", b: "12.0", diff: "+8.0以上" });
    expect(summaryCells("visibilityMin", 12, 20, 1)).toEqual({ a: "12.0", b: "20以上", diff: "−8.0以下" });
  });

  it("20以上／12.04：下限は切り上げず +7.9以上（前は +8.0）", () => {
    expect(summaryCells("visibilityMin", 20, 12.04, 1)).toEqual({ a: "20以上", b: "12.0", diff: "+7.9以上" });
  });

  // 差の下限が 0 になる境界は「0.0以上／0.0以下」（12/4 19:46 渡辺さん）。分かるのは「差 ≥ 0.03 km」で、小数1桁の安全な下限は 0.0。
  // 0.1以上にすると本当の差が 0.03 の場合を除くので切り上げない。「±0」は確定した差の書き方と紛れるので使わない。桁は digits に合わせる。
  it("20以上／19.97：丸める前の値で上限かを見る。差の下限は 0.0以上（前は 20.0／20.0、±0）", () => {
    expect(summaryCells("visibilityMin", 20, 19.97, 1)).toEqual({ a: "20以上", b: "20.0", diff: "0.0以上" });
    expect(summaryCells("visibilityMin", 19.97, 20, 1)).toEqual({ a: "20.0", b: "20以上", diff: "0.0以下" });
  });

  it("下限が 0 の差の桁は digits に合わせる（直書きしない）", () => {
    expect(tableCells(20, 19.97, 0, () => "", 20).diff).toBe("0以上");
    expect(tableCells(19.997, 20, 2, () => "", 20).diff).toBe("0.00以下");
    expect(tableCells(19.97, 20, 2, () => "", 20).diff).toBe("−0.03以下");
  });

  it("どちらも上限より下・片方が無いときは、これまでどおり", () => {
    expect(summaryCells("visibilityMin", 15, 12, 1)).toEqual({ a: "15.0", b: "12.0", diff: "+3.0" });
    expect(summaryCells("visibilityMin", 20, null, 1)).toEqual({ a: "20以上", b: "—", diff: "" });
    expect(summaryCells("visibilityMin", null, null, 1)).toEqual({ a: "—", b: "—", diff: "" });
  });

  it("視程最小のほかの行（PM2.5 など同じまとまり、気温）には当てない", () => {
    expect(summaryCells("pmMean", 20, 20, 0)).toEqual({ a: "20", b: "20", diff: "±0" });
    expect(summaryCells("dustMax", 25, 12, 0)).toEqual({ a: "25", b: "12", diff: "+13" });
    expect(summaryCells("max", 20, 12, 1)).toEqual({ a: "20.0", b: "12.0", diff: "+8.0" });
  });

  it("まとめの画面は値と差を summaryCells から出す（広げた表示・畳んだ1行・固定表示で、数だけの書き方を直に使わない）", () => {
    const src = readFileSync(new URL("../../src/ui/CompareSummary.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/summaryCells\(/);
    expect(src).not.toMatch(/signedDiff\(r\.a/);
    expect(src).not.toMatch(/v\.toFixed\(r\.digits\)/);
  });
});
