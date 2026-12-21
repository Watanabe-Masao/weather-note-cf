// 暦の本の組みの決まり（src/koyomi/kouBook.ts）。
import { describe, expect, it } from "vitest";
import { onThread, SEKKI_YOMI, sourcesOf, TERMS, threadFrameOf } from "../src/koyomi/kouBook";
import { KOU_NOTES } from "../src/koyomi/kouNotes";

describe("暦の本の組み", () => {
  it("節気は 24、どれも 3 候で、読みがある", () => {
    expect(TERMS.length).toBe(24);
    expect(TERMS.every((t) => t.kou.length === 3 && SEKKI_YOMI[t.term])).toBe(true);
    expect(TERMS[19]).toEqual({ term: "霜降", kou: ["霜始降", "霎時施", "楓蔦黄"] });
  });
  it("資料は段と由来から、重ねずに出てくる順", () => {
    const s = sourcesOf(KOU_NOTES["蟋蟀在戸"]);
    expect(new Set(s).size).toBe(s.length);
    expect(s[0]).toMatch(/暮らし歳時記/);
    expect(s.some((x) => /暦Wiki/.test(x))).toBe(true);
  });
  it("糸の枠：前と次、端は null", () => {
    expect(threadFrameOf("蟋蟀在戸")).toMatchObject({ prev: "鶺鴒鳴", next: null });
    expect(threadFrameOf("雉始雊")).toMatchObject({ prev: null, next: "黄鶯睍睆" });
    expect(threadFrameOf("雉始雊")!.thread.name).toBe("声と音");
  });
  it("目次の糸の選び", () => {
    expect(onThread(null, "霜始降")).toBe(true);
    expect(onThread("koe", "蛙始鳴")).toBe(true);
    expect(onThread("koe", "霜始降")).toBe(false);
  });
});
