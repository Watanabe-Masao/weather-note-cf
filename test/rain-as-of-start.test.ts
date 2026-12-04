// 雨の量の予報と実績（shared/rainAsOf.ts）：時点が当日のとき、観測が「そろった」かを時点の次の時刻から見る（不具合の見直し A4）。
// 直す前は 1時からつながっているかを見ていたため、比べる範囲の外（例：3時）の行が無いだけで「まだ今日の観測がそろっていません」になった。
// 比べる範囲の中で行が無い時刻は、これまでどおりそこで止まる（飛ばして先を数えない）。
import { describe, expect, it } from "vitest";
import { rainAsOf, type RainHour } from "../shared/rainAsOf";

/** n の並び（行のある時刻）から、f(n) を値にした行を作る。 */
const rows = (ns: number[], f: (n: number) => number | null): RainHour[] => ns.map((n) => ({ n, value: f(n) }));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const at = (hours: Record<number, number>) => (n: number) => hours[n] ?? 0;
/** 予報：18時 0.5・19時 0.5・20時 3（17〜19時で 1.0、17〜24時で 4.0）。 */
const fc24 = rows(range(1, 24), at({ 18: 0.5, 19: 0.5, 20: 3 }));

describe("時点が当日：観測がそろったかは、時点の次の時刻から見る", () => {
  it("範囲の外（3時）の行が無くても、17〜19時を比べる", () => {
    const ac = rows(range(1, 19).filter((n) => n !== 3), at({ 18: 1.5, 19: 0.5 }));
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "ok", from: 17, upTo: 19, fc: 1, ac: 2, diff: 1 });
    expect(r.sentence).toBe("17〜19時の雨量は、予報1.0mm・実績2.0mm。");
    // 3時の行があるときと同じ答え
    const full = rainAsOf(fc24, rows(range(1, 19), at({ 18: 1.5, 19: 0.5 })), true, "当日 17時", 17);
    expect(r).toEqual(full);
  });
  it("範囲の中（18時）の行が無ければ、そこで止まる（19時があっても飛ばさない）", () => {
    const ac = rows(range(1, 19).filter((n) => n !== 18), at({ 19: 0.5 }));
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "notYet", upTo: 17 });
    expect(r.sentence).toBe("まだ今日の観測がそろっていません。");
  });
  it("範囲の中（19時）の行が無ければ、18時までで比べる（20時があっても飛ばさない）", () => {
    const ac = rows(range(1, 20).filter((n) => n !== 19), at({ 18: 1.5, 20: 4 }));
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "ok", upTo: 18, fc: 0.5, ac: 1.5, diff: 1 });
  });
  it("範囲の中の欠測（行はあるが値が無い）は、そろった中の欠測として扱う（これまでどおり）", () => {
    const ac = rows(range(1, 19), (n) => (n === 18 ? null : 0));
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "actualMissing", upTo: 19, ac: null });
  });
  it("19時がまだ届いていない：18時までで比べる", () => {
    const ac = rows(range(1, 18).filter((n) => n !== 3), at({ 18: 1.5 }));
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "ok", upTo: 18, fc: 0.5, ac: 1.5, diff: 1 });
    expect(r.sentence).toBe("17〜18時の雨量は、予報0.5mm・実績1.5mm。");
    expect(r.bands.map((b) => [b.from, b.to, !!b.before, !!b.pending])).toEqual([
      [0, 6, true, false],
      [6, 12, true, false],
      [17, 18, false, false],
      [18, 24, false, true],
    ]);
  });
  it("観測の 0.0 mm は値として数える（そろっている）", () => {
    const ac = rows(range(18, 19), () => 0);
    const r = rainAsOf(fc24, ac, true, "当日 17時", 17);
    expect(r).toMatchObject({ state: "ok", upTo: 19, fc: 1, ac: 0, diff: -1 });
    expect(r.sentence).toBe("17〜19時の雨量は、予報1.0mm・実績0.0mm。");
  });
});

describe("時点が当日でないとき・時点が 0 のときは変わらない", () => {
  it("過ぎた日（today=false）は 24時まで（足りない時間は欠測）", () => {
    const ac = rows(range(1, 24).filter((n) => n !== 3), at({ 18: 1.5, 19: 0.5 }));
    expect(rainAsOf(fc24, ac, false, "前日 14時", 17)).toMatchObject({ state: "ok", from: 17, upTo: 24, fc: 4, ac: 2, diff: -2 });
    expect(rainAsOf(fc24, ac, false)).toMatchObject({ state: "actualMissing", from: 0, upTo: 24, ac: null });
  });
  it("fromHour=0 の当日は、これまでどおり 1時からつながっている所まで", () => {
    const ac = rows(range(1, 19).filter((n) => n !== 3), at({ 18: 1.5 }));
    const r = rainAsOf(fc24, ac, true);
    expect(r).toMatchObject({ state: "ok", upTo: 2, fc: 0, ac: 0 });
    expect(r.sentence).toBe("2時までの雨量は、予報・実績ともに0.0mm。");
    expect(rainAsOf(fc24, rows(range(2, 19), () => 0), true).state).toBe("notYet");
  });
});
