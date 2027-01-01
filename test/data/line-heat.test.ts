// 並べるの「時刻ごと」の図の段と時刻（src/lineHeat.ts）。
// 見つけたい故障：0 と「少しある」が同じ色になる・いちばん大きい値が段の外へ出る・値の無いますが 0 に見える・夜だけの行が並ぶ・光のある時刻の行が落ちる。
import { describe, expect, it } from "vitest";
import { heatHours, heatLevel, heatScale } from "../../src/lineHeat";

describe("色の段", () => {
  it("0 からの量：0 は地の色、少しでもあれば 1、いちばん多い値は 5", () => {
    const s = heatScale([0, 0.5, null, 10], true);
    expect([0, 0.5, 2, 9.9, 10].map((v) => heatLevel(v, s))).toEqual([0, 1, 2, 5, 5]);
  });
  it("気温：いちばん低い値が 1、0℃ も氷点下も段に入る", () => {
    const s = heatScale([-5, 0, 5], false);
    expect([-5, 0, 5].map((v) => heatLevel(v, s))).toEqual([1, 3, 5]);
  });
  it("上限の決まった量は、並べた中の最大でなく上限まで", () => expect(heatLevel(0.5, heatScale([0, 0.5], true, 1))).toBe(3));
  it("全部同じ値でも段が壊れない、値が無ければ目盛りも無い", () => {
    expect(heatLevel(7, heatScale([7, 7], false))).toBe(1);
    expect(heatLevel(0, heatScale([0, 0], true))).toBe(0);
    expect(heatScale([null], true)).toBeNull();
  });
});

describe("出す時刻", () => {
  const day = (on: Record<number, number>) => Array.from({ length: 24 }, (_, i) => on[i + 1] ?? null);
  it("日の光の項目は、どれかの日に光のある最初から最後まで。間の 0 の時刻は残す", () => {
    expect(heatHours([day({ 8: 0.1, 9: 0, 11: 1 }), null, day({ 7: 0, 12: 2 })], true)).toEqual([8, 9, 10, 11, 12]);
  });
  it("ほかの項目は 24 時間", () => expect(heatHours([day({ 8: 1 })], false)).toHaveLength(24));
});
