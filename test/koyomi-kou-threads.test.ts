// 七十二候の糸（src/koyomi/kouThreads.ts）：どの候も 1〜2 本の糸に乗り、糸の中は一年の順。
import { describe, expect, it } from "vitest";
import { KOU_THREADS, prevInThread, threadsOf } from "../src/koyomi/kouThreads";
import { ORDER } from "../src/koyomi/kouOrder";
import { SEKKI_NOTES } from "../src/koyomi/sekkiNotes";
import { NOW_NOTES } from "../src/koyomi/nowNotes";
import { KOU_NOTES } from "../src/koyomi/kouNotes";

// 冬至から数えた順（ORDER は小寒から始まり冬至で終わる）。
const names = ORDER.map((k) => k.name);
const fromToji = [...names.slice(-3), ...names.slice(0, -3)];

describe("七十二候の糸", () => {
  it("どの候も 1〜2 本の糸に乗る", () => {
    for (const n of names) {
      const c = threadsOf(n).length;
      expect([n, c >= 1 && c <= 2]).toEqual([n, true]);
    }
  });
  it("糸の候は 72 候の名前で、糸の中は冬至からの一年の順", () => {
    for (const t of KOU_THREADS) {
      const idx = t.kou.map((k) => fromToji.indexOf(k));
      expect(idx.every((i) => i >= 0)).toBe(true);
      expect(idx.slice(1).every((v, i) => v > idx[i])).toBe(true);
    }
  });
  it("糸の中の一つ前の候", () => {
    const koe = KOU_THREADS.find((t) => t.id === "koe")!;
    expect(prevInThread(koe, "黄鶯睍睆")).toBe("雉始雊");
    expect(prevInThread(koe, "雉始雊")).toBeNull();
  });
});

describe("節気・いまへ移した話", () => {
  it("移した話は元の候にもう無く、どれにも資料がある", () => {
    const moved = [...Object.values(SEKKI_NOTES).flat(), ...NOW_NOTES];
    // 移したのは 29 節。12/22 に清明の虹 2 つを 1 つに、穀雨の霜 3 つを 1 つに合わせて 26（中身は残した）
    expect(moved.length).toBe(26);
    expect(SEKKI_NOTES["清明"][0].text).toMatch(/夕方なら東の空/);
    expect(SEKKI_NOTES["穀雨"][0].text).toMatch(/急に冷え込む[\s\S]*八十八夜の別れ霜[\s\S]*九十九夜の泣き霜[\s\S]*防霜ファン/);
    for (const p of moved) {
      expect(p.sources.length).toBeGreaterThan(0);
      expect(/℃/.test(p.text)).toBe(false);
      const left = KOU_NOTES[p.from].parts.map((q) => q.text);
      expect(left.includes(p.text)).toBe(false);
    }
  });
  it("虹の仕組みは清明、冬の虹は小雪（12/22 渡辺さん「虹の話は二十四節気の方に」）", () => {
    expect(SEKKI_NOTES["清明"].some((p) => p.from === "虹始見")).toBe(true);
    expect(SEKKI_NOTES["小雪"].some((p) => p.from === "虹蔵不見")).toBe(true);
  });
  it("冬の日本海の雷は、秋分でなく大雪（12/22 渡辺さん）", () => {
    expect(SEKKI_NOTES["大雪"].map((p) => p.from)).toEqual(["閉塞成冬", "雷乃収声"]);
    expect(SEKKI_NOTES["秋分"]).toBeUndefined();
  });
});

describe("前の候からの一行（turn）", () => {
  it("糸の始まりの候には無く、ある候は糸の 2 つ目より後", () => {
    for (const [name, n] of Object.entries(KOU_NOTES)) {
      if (!n.turn) continue;
      expect([name, threadsOf(name).some((t) => prevInThread(t, name) !== null)]).toEqual([name, true]);
      expect(/℃/.test(n.turn)).toBe(false);
    }
    expect(KOU_NOTES["雉始雊"].turn).toBeUndefined();
  });
});
