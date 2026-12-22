// 七十二候の並びと日（src/koyomi/kouOrder.ts、12/22）。候の話のページの目盛り・始まる日・この候の日々・次の候の札が使う。
// 日付は暦の行と同じ kouOf（src/koyomi/kou.ts）で決まる。2026/12/22 は冬至 初候（乃東生）の始まり。
import { describe, expect, it } from "vitest";
import { KOU } from "../src/koyomi/kou";
import { kouIndex, kouSpan, kouStart, ORDER, wrapKou } from "../src/koyomi/kouOrder";

describe("七十二候の並びと日", () => {
  it("並びは小寒 初候から大雪 末候までの 72、名前はどれも 1 つずつ", () => {
    expect(ORDER).toHaveLength(72);
    expect(ORDER[0]).toMatchObject({ term: "小寒", part: "初候", name: "芹乃栄" });
    expect(ORDER.at(-1)).toMatchObject({ term: "冬至", part: "末候", name: "雪下出麦" });
    expect(new Set(ORDER.map((k) => k.name)).size).toBe(72);
    expect(ORDER.map((k) => k.name)).toEqual(Object.values(KOU).flat().map(([n]) => n));
    expect(kouIndex("芹乃栄")).toBe(0);
    expect(kouIndex("無い名前")).toBe(-1);
  });
  it("番号の差は 0〜71 に回る（冬至 末候の次は小寒 初候）", () => {
    expect(wrapKou(kouIndex("芹乃栄") - kouIndex(ORDER[71].name))).toBe(1);
    expect(wrapKou(-1)).toBe(71);
    expect(wrapKou(0)).toBe(0);
  });
  it("その日を含む候の始まる日：冬至 初候は 12/22 から、候の中のどの日でも同じ", () => {
    expect(kouStart("2026-12-22")).toBe("2026-12-22");
    expect(kouStart("2026-12-24")).toBe("2026-12-22");
    expect(kouStart("2026-12-21")).not.toBe("2026-12-22");
  });
  it("その名前の候の日々：続いた 4〜6 日、半年先の候も見つかる", () => {
    const days = kouSpan("乃東生", "2026-12-22");
    expect(days[0]).toBe("2026-12-22");
    expect(days.length).toBeGreaterThanOrEqual(4);
    expect(days.length).toBeLessThanOrEqual(6);
    expect(kouSpan("東風解凍", "2026-12-22")[0]).toBe("2027-02-04"); // 立春 初候、先の候
    expect(kouSpan("鱖魚群", "2026-12-22").at(-1)).toBe("2026-12-21"); // 大雪 末候、過ぎた候
    expect(kouSpan("乃東枯", "2026-12-22")[0]).toBe("2026-06-21"); // ちょうど半年離れた候は、過ぎた側
  });
});
