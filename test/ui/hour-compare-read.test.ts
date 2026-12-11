import { describe, expect, it } from "vitest";
import { averageWord, devPairDiff, fewDaysNote, hourDiff, jmaDiffCell, pairDiff } from "../../src/hourCompareRead";

// 時刻ごとの比べの読み取りの枠で、差を出すか・どの言葉にするか（段1 比べ、rd-1a）。
// 12/11 に HourCompare の中から移しただけ。決め方を変えていないことを、変種（欠け・予報の時間・視程の 20・日数の欠け）で確かめる。

describe("2 つの値の差（hourDiff・pairDiff）", () => {
  it("ふつうは符号つきの差、片方が欠けたら空", () => {
    expect(hourDiff("temp", "℃", 12.5, 10)).toBe("+2.5");
    expect(hourDiff("temp", "℃", 10, 12.5)).toBe("−2.5");
    expect(hourDiff("temp", "℃", null, 10)).toBe("");
    expect(hourDiff("temp", "℃", 10, null)).toBe("");
  });

  it("視程は 20 がからむと、値の表と同じ決まり（下の端どうしを切り捨て、両方 20 なら不明。固定の答えは test/data/visibility-diff.test.ts）", () => {
    expect(hourDiff("visibility", "km", 20, 12.04)).toBe("+7.9以上");
    expect(hourDiff("visibility", "km", 20, 19.97)).toBe("長い（差は不明）");
    expect(hourDiff("visibility", "km", 20, 20)).toBe("不明");
  });

  it("比べる日が無いとき・日照時間（h）は差を出さない", () => {
    expect(pairDiff(false, "temp", "℃", 12, 10)).toBe("");
    expect(pairDiff(true, "sun", "h", 1, 0)).toBe("");
    expect(pairDiff(true, "temp", "℃", 12, 10)).toBe("+2.0");
  });
});

describe("手前の期間の代表と日数の注", () => {
  it("視程は中央値、ほかは平均", () => {
    expect(averageWord("visibility")).toBe("中央値");
    expect(averageWord("temp")).toBe("平均");
  });

  it("値のあった日が期間より少ないときだけ、少ない方の日数を添える（視程だけ）", () => {
    expect(fewDaysNote("visibility", [7, 7], 7)).toBe("");
    expect(fewDaysNote("visibility", [5, 6], 7)).toBe("（5日）");
    expect(fewDaysNote("visibility", [undefined, 6], 7)).toBe("（6日）"); // 比較の日の欠け
    expect(fewDaysNote("visibility", [null, undefined], 7)).toBe("");
    expect(fewDaysNote("temp", [3], 7)).toBe(""); // 平均には添えない
  });
});

describe("手前との差どうしの差（devPairDiff）", () => {
  it("対象のずれ − 比較のずれ", () => {
    expect(devPairDiff("temp", "℃", 12, 10, 9, 8)).toBe("+1.0"); // (2) − (1)
  });

  it("どれか 1 つでも欠けたら空", () => {
    expect(devPairDiff("temp", "℃", null, 10, 9, 8)).toBe("");
    expect(devPairDiff("temp", "℃", 12, 10, 9, null)).toBe("");
  });

  it("視程で 20（以上）がからむと、ずれの差は分からない（空）", () => {
    expect(devPairDiff("visibility", "km", 20, 15, 10, 8)).toBe("");
    expect(devPairDiff("visibility", "km", 12, 15, 10, 20)).toBe("");
    expect(devPairDiff("visibility", "km", 12, 15, 10, 8)).toBe("−5.0"); // (12−15) − (10−8)
  });
});

describe("気象庁の予報との差の欄（jmaDiffCell）", () => {
  const base = { observed: 14.2, forecastHour: false, jmaSame: 13, jmaNear: "13.0", unit: "℃" };

  it("同じ時刻の予報と観測があれば差", () => {
    expect(jmaDiffCell(base)).toEqual({ kind: "diff", text: "+1.2" });
  });

  it("予報の時間（観測でない）なら比べない", () => {
    expect(jmaDiffCell({ ...base, forecastHour: true })).toEqual({ kind: "none" });
  });

  it("観測が欠けたら出さない", () => {
    expect(jmaDiffCell({ ...base, observed: null })).toEqual({ kind: "none" });
  });

  it("予報が近い時刻の値しか無いときは、差を出さず理由を（DS-05）", () => {
    expect(jmaDiffCell({ ...base, jmaSame: null, jmaNear: "15.0（15時）" })).toEqual({ kind: "why" });
  });

  it("予報の点が無い（近い時刻も「—」）なら何も出さない", () => {
    expect(jmaDiffCell({ ...base, jmaSame: null, jmaNear: "—" })).toEqual({ kind: "none" });
  });

  it("予報と同じ値なら差は「±0.0」（0 を欠けと取り違えない。桁は気温の 1 桁）", () => {
    expect(jmaDiffCell({ ...base, observed: 13 })).toEqual({ kind: "diff", text: "±0.0" });
  });
});
