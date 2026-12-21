// 七十二候の「候の話」（src/koyomi/kouNotes.ts）の決まりを、データの側で確かめる。
// 決まり：気づきは候の名前の言葉か意味から出るもの（tie の字が名前の中にある）、資料がある、℃ を書かない、言い伝えは「伝わる」。
import { describe, expect, it } from "vitest";
import { KOU } from "../src/koyomi/kou";
import { KOU_NOTES, type KouNote, kouNoteOf, kouNoteOk } from "../src/koyomi/kouNotes";

const names = Object.values(KOU).flatMap((t) => t.map(([n]) => n));
const base: KouNote = { origin: "中国の版から変わらない候です。", originSources: ["暦Wiki"], kind: "言葉", text: "麦の話。", tie: "麦", sources: ["暮らし歳時記"], checked: "2026-12-21" };

describe("候の話", () => {
  it("今ある話はどれも決まりに合う（名前は 72 候の中、つながりの字が名前にある、資料がある、℃ が無い）", () => {
    const keys = Object.keys(KOU_NOTES);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      expect(names, k).toContain(k);
      expect(kouNoteOk(k, KOU_NOTES[k]), k).toBe(true);
    }
  });
  it("作る順の始まり：冬至の 3 候に話がある", () => {
    for (const k of KOU.冬至.map(([n]) => n)) expect(kouNoteOf(k, KOU_NOTES), k).not.toBeNull();
  });
  it("決まりに合わない話は出さない", () => {
    expect(kouNoteOf("雪下出麦", { 雪下出麦: base })).not.toBeNull();
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, tie: "" } })).toBeNull(); // つながりが空
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, tie: "桜" } })).toBeNull(); // 名前に無い字
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, sources: [] } })).toBeNull(); // 資料が無い
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, text: "平年は 5℃。" } })).toBeNull(); // 気温の数
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, kind: "言い伝え", text: "麦の神がいる。" } })).toBeNull(); // 言い伝えなのに断定
    expect(kouNoteOf("雪下出麦", { 雪下出麦: { ...base, kind: "言い伝え", text: "麦の神がいると伝わる（ある村）。" } })).not.toBeNull();
    expect(kouNoteOf("麦踏", { 麦踏: base })).toBeNull(); // 72 候に無い名前
    expect(kouNoteOf("乃東生", {})).toBeNull();
  });
});
