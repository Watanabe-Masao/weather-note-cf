// 月を画像にして覚える前の確かめ（src/ui/moonStill.ts、2026-12-24）：中身が失われたキャンバスを覚えると、説明を開き直しても
// 月が戻らない。
import { describe, expect, it } from "vitest";
import { drawn } from "../../src/ui/moonStill";

const N = 4;
const disc = Array.from({ length: N * N * 4 }, (_, i) => (i % 4 === 3 && [5, 6, 9, 10].includes((i - 3) / 4) ? 255 : 0));

describe("月の画像を覚えてよいか", () => {
  it("描いた所が残っていれば覚え、失われていれば覚えない", () => {
    expect(drawn(disc, (x, y) => disc[(y * N + x) * 4 + 3], N)).toBe(true);
    expect(drawn(disc, () => 0, N)).toBe(false);
  });
  it("何も描かない月（新月）は、空のままでよい", () => {
    expect(drawn(disc.map(() => 0), () => 0, N)).toBe(true);
  });
});
