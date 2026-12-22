// 暦の本の戻る道（src/koyomi/kouTrail.ts、12/22 渡辺さん「戻る動線設計」）。画面の上の動きは test/ui/kou-story.test.ts。
import { describe, expect, it } from "vitest";
import { backName, isBackTo, type Place } from "../src/koyomi/kouTrail";

const names = ["乃東生", "麋角解", "雪下出麦"];
const nameAt = (i: number) => names[i];
const page = (at: number): Place => ({ view: null, at, top: 0 });

describe("戻る道", () => {
  it("戻る先の名前：候のページは候の名前、扉は節気の名前、糸は「七十二候の糸」。積みが空なら出さない", () => {
    expect(backName([], nameAt)).toBeNull();
    expect(backName([page(1)], nameAt)).toBe("麋角解");
    expect(backName([page(0), { view: { door: "冬至" }, at: 0, top: 0 }], nameAt)).toBe("冬至");
    expect(backName([page(0), { view: { index: true, thread: "kemono" }, at: 0, top: 120 }], nameAt)).toBe("七十二候の糸");
  });
  it("いちばん上（一つ前）だけを見る", () => {
    expect(backName([{ view: { door: "冬至" }, at: 0, top: 0 }, page(2)], nameAt)).toBe("雪下出麦");
  });
  it("行き先が一つ前にいた候のページなら戻る。扉・糸や、別の候は戻るにしない", () => {
    expect(isBackTo([page(1)], 1)).toBe(true);
    expect(isBackTo([page(1)], 2)).toBe(false);
    expect(isBackTo([page(1), { view: { door: "冬至" }, at: 1, top: 0 }], 1)).toBe(false);
    expect(isBackTo([], 0)).toBe(false);
  });
});
