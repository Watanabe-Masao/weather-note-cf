// 気温の立ち位置（#646、DS-11）：順位と統計値の数え方。
import { describe, expect, it } from "vitest";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { mdIndex, normalWord, placeWord, r1, ranksOf, spreadAt, spreadWord, statsOf } from "../../src/ui/tempStanding";

describe("気温の立ち位置", () => {
  it("統計値：平均・中央値・四分位・母標準偏差", () => {
    const s = statsOf([10, 12, 14, 16, 18])!;
    expect(s.mean).toBe(14);
    expect(s.median).toBe(14);
    expect(s.q1).toBe(12);
    expect(s.q3).toBe(16);
    expect(s.sd).toBeCloseTo(Math.sqrt(8));
    expect([s.lo, s.hi, s.n]).toEqual([10, 18, 5]);
    expect(statsOf([10, 11, 12, 13])!.median).toBe(11.5);
    expect(statsOf([])).toBeNull();
  });

  it("同じ値は同じ順位", () => {
    expect(ranksOf([20, 18, 18, 15], 18)).toEqual({ high: 2, low: 2, same: 2 });
    expect(ranksOf([20, 18, 15], 21)).toEqual({ high: 1, low: 4, same: 0 }); // 範囲に入らない値（予報の値なら）
  });

  it("近い側から言う", () => {
    const v = [21, 18, 17, 16, 15, 14, 13];
    expect(placeWord(v, 21)).toBe("いちばん高い");
    expect(placeWord(v, 17)).toBe("高い方から3番目");
    expect(placeWord(v, 14)).toBe("低い方から2番目");
    expect(placeWord(v, 13)).toBe("いちばん低い");
    expect(placeWord(v, 16)).toBe("高い方から4番目"); // 真ん中は高い方から
  });

  it("平均からの離れの言葉（標準偏差の個数）", () => {
    expect(spreadWord(0.3)).toBe("ふつう");
    expect(spreadWord(-0.7)).toBe("やや低め");
    expect(spreadWord(1.5)).toBe("高め");
    expect(spreadWord(-2.2)).toBe("かなり低い");
  });

  it("比べるのは小数1桁に丸めた値（DS-08）", () => {
    expect(r1(14.25)).toBe(14.3);
    expect(r1(14.24)).toBe(14.2);
    expect(ranksOf([r1(18.04), r1(17.96)], r1(18.0)).same).toBe(2);
  });
});

describe("平年との比べ（inbox-1・Q17）", () => {
  it("暦の日の位置：2/29 を含む 366 日", () => {
    expect([mdIndex("01-01"), mdIndex("02-29"), mdIndex("03-01"), mdIndex("12-31")]).toEqual([0, 59, 60, 365]);
  });
  it("言葉：50% 点まで「ふつう」、80% 点まで「やや」、95% 点まで「高め・低め」、その先「かなり」。境目ちょうどは内側", () => {
    const p = [2, 3.5, 5] as const;
    expect([0, 2, -2, 2.1, -3.5, 3.6, 5, -5.1].map((g) => normalWord(g, p))).toEqual(["ふつう", "ふつう", "ふつう", "やや高め", "やや低め", "高め", "高め", "かなり低い"]);
  });
  it("境目の表：高知の 366 日 × 3 つ、点は小さい順で、表に無い地点は null", () => {
    for (const k of ["max", "min", "temp"] as const) {
      const t = NORMAL_SPREAD[0].p[k];
      expect(t).toHaveLength(366);
      for (const [a, b, c] of t) expect(0 < a && a <= b && b <= c && c < 15).toBe(true);
    }
    expect(spreadAt(NORMAL_SPREAD, "47893", "max", "2026-11-10")).toEqual(NORMAL_SPREAD[0].p.max[mdIndex("11-10")]);
    expect(spreadAt(NORMAL_SPREAD, "00000", "max", "2026-11-10")).toBeNull();
  });
});
