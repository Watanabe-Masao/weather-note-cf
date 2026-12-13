// 曜日のページの下限（12/13 段2 の再審査 SA-R2-04、本番の誤り）：下限 82.5mm を「少なくとも 83」、雨の日 1/8 を「少なくとも 13%」と、
// 下限より大きく言っていた。下限は見せる桁で切り捨てる（#1002 の formatLower と同じ決まり）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { weekDays, weekGroupText, weekText } from "../../src/monthWeek";

describe("曜日のページの下限は切り上げない", () => {
  it("降水量：判明分 82.5mm（4日中3日）は「少なくとも 82.5」（0.1 の桁）", () => {
    expect(weekText({ v: 82.5, expected: 4, used: 3, lower: true }, false, 1)).toBe("少なくとも 82.5");
  });
  it("桁を 0 にしても切り上げない：82.5 は「少なくとも 82」", () => {
    expect(weekText({ v: 82.5, expected: 4, used: 3, lower: true }, false, 0)).toBe("少なくとも 82");
  });
  it("まとめた曜日の雨の日：8日中1日が分かり 1日欠けは「少なくとも 12%」（12.5% を切り上げない）", () => {
    expect(weekGroupText({ v: 1, expected: 8, used: 7, lower: true }, { count: true, digits: 0, unit: "日" })).toBe("少なくとも 12%");
  });
  it("そろったときは今までどおり四捨五入（1/8 は 13%）", () => {
    expect(weekGroupText({ v: 1, expected: 8, used: 8, lower: false }, { count: true, digits: 0, unit: "日" })).toBe("13%");
  });
});

describe("曜日のページの下限 0 は「—」（DS-10、再審査3 SA-R3-03）", () => {
  const z = { v: 0, expected: 8, used: 7, lower: true };
  it("降水量の下限 0 は「—」で、日数も添えない（前は「少なくとも 0.0」）", () => {
    expect(weekText(z, false, 1)).toBe("—");
    expect(weekDays(z, false, true)).toBe("");
  });
  it("雨の日の下限 0 は「—」で「/8」も添えない（前は「少なくとも 0」）", () => {
    expect(weekText(z, true, 0)).toBe("—");
    expect(weekDays(z, true, false)).toBe("");
  });
  it("まとめた曜日の割合の下限 0 は「—」（前は「少なくとも 0%」）", () => {
    expect(weekGroupText(z, { count: true, digits: 0, unit: "日" })).toBe("—");
    expect(weekGroupText(z, { digits: 1, unit: "mm" })).toBe("—");
  });
  it("8日全部そろって 0 なら 0.0mm・0%（確定の 0 は値）", () => {
    const all0 = { v: 0, expected: 8, used: 8, lower: false };
    expect(weekText(all0, false, 1)).toBe("0.0");
    expect(weekGroupText(all0, { count: true, digits: 0, unit: "日" })).toBe("0%");
  });
});
