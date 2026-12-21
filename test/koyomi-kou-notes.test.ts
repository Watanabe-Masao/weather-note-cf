// 七十二候の「候の話」（src/koyomi/kouNotes.ts）の決まりを、データの側で確かめる。
// 決まり：段は 情景 → 発見 → 科学 → 文化・歴史 → 暮らし の順（情景から始め、飛ばしてよい）、どの段も候の名前の字とつながる（tie）、
// どの段にも資料がある、℃ を書かない、言い伝えは「伝わる」。
import { describe, expect, it } from "vitest";
import { KOU } from "../src/koyomi/kou";
import { KOU_NOTES, type KouNote, kouNoteOf, kouNoteOk } from "../src/koyomi/kouNotes";

const names = Object.values(KOU).flatMap((t) => t.map(([n]) => n));
const base: KouNote = {
  parts: [
    { stage: "情景", text: "麦が芽を出すころ。", sources: ["暮らし歳時記"] },
    { stage: "文化・歴史", text: "中国の版では別の候でした。", sources: ["暦Wiki"] },
  ],
  tie: "麦",
  checked: "2026-12-21",
};
const swap = (i: number, part: Partial<KouNote["parts"][number]>): KouNote => ({ ...base, parts: base.parts.map((p, j) => (j === i ? { ...p, ...part } : p)) });

describe("候の話", () => {
  it("今ある話はどれも決まりに合う（名前は 72 候の中、つながりの字が名前にある、段の順番、資料、℃ が無い）", () => {
    const keys = Object.keys(KOU_NOTES);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      expect(names, k).toContain(k);
      expect(kouNoteOk(k, KOU_NOTES[k]), k).toBe(true);
    }
  });
  it("作る順の始まり：冬至の 3 候に話があり、どれも情景と文化・歴史（由来）の段を持つ", () => {
    for (const k of KOU.冬至.map(([n]) => n)) {
      const n = kouNoteOf(k, KOU_NOTES);
      expect(n, k).not.toBeNull();
      expect(n?.parts.map((p) => p.stage), k).toEqual(expect.arrayContaining(["情景", "文化・歴史"]));
    }
  });
  it("決まりに合わない話は出さない", () => {
    const ok = (n: KouNote, name = "雪下出麦") => kouNoteOf(name, { [name]: n });
    expect(ok(base)).not.toBeNull();
    expect(ok({ ...base, tie: "" })).toBeNull(); // つながりが空
    expect(ok({ ...base, tie: "桜" })).toBeNull(); // 名前に無い字
    expect(ok(swap(1, { sources: [] }))).toBeNull(); // 資料が無い段
    expect(ok(swap(0, { text: "平年は 5℃。" }))).toBeNull(); // 気温の数
    expect(ok(swap(1, { text: "麦の神の言い伝えがある。" }))).toBeNull(); // 言い伝えなのに断定
    expect(ok(swap(1, { text: "麦の神がいると伝わる言い伝え（ある村）。" }))).not.toBeNull();
    expect(ok({ ...base, parts: [...base.parts].reverse() })).toBeNull(); // 情景から始まらない・順番が逆
    expect(ok({ ...base, parts: [base.parts[0], { ...base.parts[1], stage: "暮らし" }, { ...base.parts[1], stage: "発見" }] })).toBeNull(); // 暮らしのあとに発見
    expect(ok({ ...base, parts: [base.parts[0], base.parts[1], base.parts[1]] })).toBeNull(); // 同じ段が 2 つ
    expect(ok({ ...base, parts: [base.parts[0]] })).toBeNull(); // 情景だけ
    expect(ok(base, "麦踏")).toBeNull(); // 72 候に無い名前
    expect(kouNoteOf("乃東生", {})).toBeNull();
  });
});
