// ふだんの動き（shared/claims/moveUsual.ts・shared/words/moveUsual.ts）：数の足し合わせ・点の配り・最低の境目・言わないとき。
import { describe, expect, it } from "vitest";
import { type MoveUsual, moveUsualOf } from "../shared/claims/moveUsual";
import { readSaid } from "../shared/said";
import { moveFigureSaid, moveNearSaid, moveSourceSaid } from "../shared/words/moveUsual";

const WINTER = "2026-12-29";
const DAYS = { 冬: WINTER, 春: "2026-04-10", 夏: "2026-07-10", 秋: "2026-10-10" };
const of = (o: Partial<Parameters<typeof moveUsualOf>[0]> = {}) => moveUsualOf({ station: "47893", item: "max", day: WINTER, lead: 3, issue: 14, ...o });
const ok = (m: MoveUsual) => {
  if (m.kind !== "ok") throw new Error(m.kind);
  return m;
};

describe("ふだんの動き：状態", () => {
  it("どの季節・何日前でも、点は 10 個、色の点の数は「10 日に N 日」と同じ、数えた日は 440 日以上", () => {
    let n = 0;
    for (const day of Object.values(DAYS))
      for (const [item, leads] of [["max", [7, 6, 5, 4, 3, 2]], ["min", [7, 6, 5, 4, 3]]] as const)
        for (const lead of leads) {
          const m = ok(of({ item, day, lead }));
          expect(m.columns.reduce((a, c) => a + c.dots, 0)).toBe(10);
          expect(m.columns.reduce((a, c) => a + (c.near ? c.dots : 0), 0)).toBe(m.nearDays);
          expect(m.days).toBeGreaterThanOrEqual(440);
          n++;
        }
    expect(n).toBe(44);
  });
  it("列は動きの大きさ（上へと下へは分けない）。色の列は 1℃ 以内の 2 つ。いまの予報の 1℃ 以内の気温も渡す（氷点下も）", () => {
    // 冬の最高の 3 日前：15・28・98・186・100・20・4 日 → 同じ 186・1℃ 198・2℃ 48・3℃ 以上 19（451 日）
    expect(ok(of()).columns).toEqual([
      { size: "same", dots: 4, near: true },
      { size: "one", dots: 5, near: true },
      { size: "two", dots: 1, near: false },
      { size: "more", dots: 0, near: false },
    ]);
    expect(ok(of()).around).toEqual({ lo: 13, hi: 15 });
    expect(ok(of({ item: "min", issue: -1 })).around).toEqual({ lo: -2, hi: 0 });
  });
  it("季節は対象日で分ける：最高の 3 日前は冬 9 日・春 7 日（fm02.py の 1℃ 以内 85%・75%）", () => {
    expect(ok(of()).nearDays).toBe(9);
    expect(ok(of({ day: DAYS.春 })).nearDays).toBe(7);
    // 4 つの季節の割り当て：同じ動きの日数（fm02.py の最高 3 日前）で見分ける
    expect(Object.values(DAYS).map((day) => ok(of({ day })).days)).toEqual([451, 460, 460, 449]);
    expect(ok(of({ day: DAYS.夏, lead: 7 })).nearDays).not.toBe(ok(of({ day: DAYS.秋, lead: 7 })).nearDays);
    expect(ok(of({ day: "2026-02-28" })).days).toBe(ok(of()).days);
    expect(ok(of({ day: "2026-03-01" })).days).toBe(ok(of({ day: DAYS.春 })).days);
  });
  it("最低の 2 日前は、一日の最低の最後の予報（前日の朝の最低とつなげない）。最高の 2 日前は数える", () => {
    expect(of({ item: "min", lead: 2 })).toEqual({ kind: "last", item: "min" });
    expect(of({ lead: 2 }).kind).toBe("ok");
  });
  it("言わないとき：数えていない地点・前日と当日・8 日前・値が無い", () => {
    expect(of({ station: "47662" })).toEqual({ kind: "none", why: "station" });
    for (const lead of [0, 1, 8]) for (const item of ["max", "min"] as const) expect(of({ item, lead })).toEqual({ kind: "none", why: "lead" });
    expect(of({ issue: null })).toEqual({ kind: "none", why: "value" });
    expect(of({ item: "min", lead: 2, issue: null })).toEqual({ kind: "none", why: "value" });
  });
});

describe("ふだんの動き：言葉", () => {
  it("過去の数を過去の形で言い、誰の数か・季節・日数・どこまでの動きかを添える", () => {
    const m = ok(of());
    expect(readSaid(moveNearSaid(m))).toBe("10日に9日は");
    expect(readSaid(moveFigureSaid(m, 14))).toBe("最高：いまの予報は14℃。過去の同じ日数前の予報は、10日に9日は前日の予報との差が1℃以内でした");
    expect(readSaid(moveSourceSaid(m))).toBe(`Weather Note の集計（高知の冬、2021年11月〜2026年10月の${m.days}日）。途中で動いて戻った日も、1℃以内に入ります。実際の気温に当たる割合ではありません。`);
  });
});
