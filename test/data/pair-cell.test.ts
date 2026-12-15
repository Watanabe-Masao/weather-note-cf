// 表の差の欄（全体レビュー B2-08）：組が欠けていれば、その行で比べた日数を添える。
import { describe, expect, it } from "vitest";
import { pairCell } from "../../src/ui/MonthReview";
import { NO_USED } from "../support/pairs";

describe("表の差の欄（B2-08）", () => {
  it("組がそろっていれば差だけ", () => {
    expect(pairCell({ a: 3, b: 1, d: 2, pairs: 30, expected: 30, used: NO_USED }, 0)).toEqual({ diff: "+2" });
  });
  it("組が欠けていれば、差の下に「N日で」を添える：片側が「—」でも「±0」だけにしない", () => {
    expect(pairCell({ a: 0, b: 0, d: 0, pairs: 12, expected: 30, used: NO_USED }, 0)).toEqual({ diff: "±0", diffNote: "12日で" });
  });
  it("差を出せなければ「—」", () => {
    expect(pairCell(null, 0)).toEqual({ diff: "—" });
  });
});
