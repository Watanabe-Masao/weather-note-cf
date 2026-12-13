// 向こう1か月の見通し（src/ui/MonthOutlook.tsx の classesOf）：階級の言葉と確率の組を、項目ごとに取り違えない。
// 12/13 試験の在り方の外の審査 T1-04（P1）：降水量だけ階級の並びを逆にしても、関わる試験が通っていた（e2e は雨の判定の言葉までしか見ない）。
// 項目ごとに互いに違う確率を置き、階級名と確率を同じ文字で確かめる（合計 100 だけでは通る）。
import { describe, expect, it } from "vitest";
import { leanOf } from "../../shared/monthForecast";
import { classesOf } from "../../src/ui/MonthOutlook";

const line = (p: Parameters<typeof classesOf>[0]) => classesOf(p).map((c) => `${c.word} ${c.pct}%${c.top ? "★" : ""}`).join("｜");

describe("1 か月予報の階級と確率の組", () => {
  it("気温：低い 10・平年並 30・高い 60", () => {
    expect(line({ kind: "気温", below: 10, normal: 30, above: 60 })).toBe("低い 10%｜平年並 30%｜高い 60%★");
  });
  it("降水量：少ない 20・平年並 30・多い 50（気温と違う並び）", () => {
    expect(line({ kind: "降水量", below: 20, normal: 30, above: 50 })).toBe("少ない 20%｜平年並 30%｜多い 50%★");
  });
  it("日照時間：少ない 50・平年並 30・多い 20", () => {
    expect(line({ kind: "日照時間", below: 50, normal: 30, above: 20 })).toBe("少ない 50%★｜平年並 30%｜多い 20%");
  });
  it("言葉の太字（leanOf）も同じ組から（降水量 20・30・50 は多い向き）", () => {
    expect(leanOf({ kind: "降水量", below: 20, normal: 30, above: 50 } as Parameters<typeof leanOf>[0])).toBe("多い");
  });
});
