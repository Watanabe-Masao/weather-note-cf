// 暦の本の組みの決まり（src/koyomi/kouBook.ts）。
import { describe, expect, it } from "vitest";
import { onThread, reachWords, SEKKI_YOMI, sourcesOf, TERM_SEASON, TERMS, threadFrameOf, threadReach } from "../src/koyomi/kouBook";
import { KOU_THREADS } from "../src/koyomi/kouThreads";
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
  it("糸の枠：前と次。端の候は反対の端へ巡る（一年をひと回りする糸、12/22）", () => {
    expect(threadFrameOf("蟋蟀在戸")).toMatchObject({ prev: "鶺鴒鳴", next: "雉始雊" });
    expect(threadFrameOf("雉始雊")).toMatchObject({ prev: "蟋蟀在戸", next: "黄鶯睍睆" });
    expect(threadFrameOf("雉始雊")!.thread.name).toBe("声と音");
  });
  it("左の丸は、一行が受けている候（対の候など 7 つは隣ではなくもっと前の候）。どれも同じ糸の、前にある候", () => {
    const from = { 麦秋至: "雪下出麦", 乃東枯: "乃東生", 玄鳥去: "玄鳥至", 雷乃収声: "雷乃発声", 霜始降: "草露白", 蟄虫坏戸: "蟄虫啓戸", 虹蔵不見: "虹始見" };
    for (const [name, prev] of Object.entries(from)) {
      const f = threadFrameOf(name)!;
      expect([name, f.prev]).toEqual([name, prev]);
      expect(f.thread.kou.indexOf(prev)).toBeGreaterThanOrEqual(0);
      expect(f.thread.kou.indexOf(prev)).toBeLessThan(f.thread.kou.indexOf(name));
    }
  });
  it("七十二候の糸の選び", () => {
    expect(onThread(null, "霜始降")).toBe(true);
    expect(onThread("koe", "蛙始鳴")).toBe(true);
    expect(onThread("koe", "霜始降")).toBe(false);
  });
  it("糸の範囲は画面の順（小寒から）で言う：年をまたぐ獣と魚は「大雪から冬至まで」", () => {
    const of = (id: string) => reachWords(threadReach(KOU_THREADS.find((t) => t.id === id)!));
    expect(of("kemono")).toBe("大雪から冬至まで");
    expect(of("koe")).toBe("小寒から寒露まで");
    for (const t of KOU_THREADS) {
      const r = threadReach(t);
      expect(new Set(r.kou)).toEqual(new Set(t.kou));
      expect(TERMS.findIndex((x) => x.term === r.from)).toBeLessThanOrEqual(TERMS.findIndex((x) => x.term === r.to));
    }
  });
  it("糸の頭の挿絵の候は、その糸に乗る候", () => {
    for (const t of KOU_THREADS) expect([t.id, t.kou.includes(t.face)]).toEqual([t.id, true]);
  });
  it("節気ごとの暦の季節：立春・立夏・立秋・立冬から切り替わる", () => {
    const at = (term: string) => TERM_SEASON[TERMS.findIndex((t) => t.term === term)];
    expect([at("小寒"), at("大寒"), at("立春"), at("穀雨"), at("立夏"), at("立秋"), at("霜降"), at("立冬"), at("冬至")]).toEqual(["冬", "冬", "春", "春", "夏", "秋", "秋", "冬", "冬"]);
  });
});
