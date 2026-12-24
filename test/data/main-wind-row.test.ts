// 比べのまとめの「主な風向」の行（src/ui/day/tileWords.tsx mainWindRow）。test/ui/compare-summary-read.test.ts から移した（部品のファイルを読むため）。
import { describe, expect, it } from "vitest";
import { readSaid } from "../../shared/said";
import { mainWindRow } from "../../src/ui/day/tileWords";

const windDirWord = (...x: Parameters<typeof mainWindRow>) => {
  const said = mainWindRow(...x);
  return said && readSaid(said);
};

describe("主な風向の言葉（mainWindRow）", () => {
  it("最頻の向きがあれば、その方位", () => {
    expect(windDirWord({ n: 20, calm: 4, mode: "ne" })).toBe("北東");
  });
  it("風はあるが最頻が決まらなければ「定まらない」。静穏だけの日も同じ", () => {
    expect(windDirWord({ n: 20, calm: 0, mode: null })).toBe("定まらない");
    expect(windDirWord({ n: 0, calm: 24, mode: null })).toBe("定まらない");
  });
  it("風の記録が無い（欠け）なら無し", () => {
    expect(windDirWord({ n: 0, calm: 0, mode: null })).toBeNull();
    expect(windDirWord(null)).toBeNull();
  });
});
