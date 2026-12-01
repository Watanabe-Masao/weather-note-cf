// 読み取りの欄の気象庁の予報（DS-05）：3時間ごとの間の時刻は、いちばん近い時刻の値をその時刻つきで。ずれは1時間以内だけ。
import { describe, expect, it } from "vitest";
import { jmaNearText } from "../../src/ui/jmaTemps";

const P = [
  { hour: 9, v: 11 },
  { hour: 12, v: 16 },
  { hour: 15, v: 15 },
  { hour: 18, v: 12 },
];

describe("気象庁の予報の読み取り（jmaNearText）", () => {
  it("その時刻の値があれば、そのまま小数1桁（気象庁の整数も 15.0、DS-08）", () => {
    expect(jmaNearText(P, 15)).toBe("15.0");
  });
  it("間の時刻は、いちばん近い時刻の値を時刻つきで（14時 → 15時、13時 → 12時）", () => {
    expect(jmaNearText(P, 14)).toBe("15.0（15時）");
    expect(jmaNearText(P, 13)).toBe("16.0（12時）");
  });
  it("1時間より離れていれば出さない（値を作り足さない）", () => {
    expect(jmaNearText(P, 21)).toBe("—");
    expect(jmaNearText(P, 6)).toBe("—");
    expect(jmaNearText(P, 7)).toBe("—");
    expect(jmaNearText(P, 8)).toBe("11.0（9時）");
  });
  it("点が無ければ「—」", () => {
    expect(jmaNearText([], 12)).toBe("—");
  });
});
