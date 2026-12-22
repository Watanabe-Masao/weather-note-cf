// 七十二候の「候の話」（src/koyomi/kouNotes.ts）の決まりを、データの側で確かめる。
// 決まり：段は 情景 → 発見 → 科学 → 文化・歴史 → 暮らし の順（情景から始め、飛ばしてよい）、どの段も候の名前の字とつながる（tie）、
// どの段にも資料がある、℃ を書かない、言い伝えは「伝わる」。
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { KOU } from "../src/koyomi/kou";
import { KOU_NOTES, type KouNote, kouNoteOf, kouNoteOk } from "../src/koyomi/kouNotes";
import { KOU_NOTES_AKI } from "../src/koyomi/kouNotes/aki";
import { KOU_NOTES_FUYU } from "../src/koyomi/kouNotes/fuyu";
import { KOU_NOTES_HARU } from "../src/koyomi/kouNotes/haru";
import { KOU_NOTES_KAN } from "../src/koyomi/kouNotes/kan";
import { KOU_NOTES_NATSU } from "../src/koyomi/kouNotes/natsu";

/** 見出しの字数の上限（390 幅で 2 行に収まるくらい）。 */
const HEAD_MAX = 16;
const names = Object.values(KOU).flatMap((t) => t.map(([n]) => n));
const base: KouNote = {
  head: "雪の下の、麦の芽",
  parts: [
    { stage: "情景", text: "麦が芽を出すころ。", sources: ["暮らし歳時記"] },
    { stage: "暮らし", text: "冬の麦畑では、麦踏みが行われます。", sources: ["暮らし歳時記"] },
  ],
  origin: { text: "中国の版では別の候でした。", sources: ["暦Wiki"] },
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
  it("作る順の始まり：冬至の 3 候に話があり、どれも情景から始まり、暦の小さな話（由来）を持つ", () => {
    for (const k of KOU.冬至.map(([n]) => n)) {
      const n = kouNoteOf(k, KOU_NOTES);
      expect(n, k).not.toBeNull();
      expect(n?.parts[0].stage, k).toBe("情景");
      expect(n?.origin.text, k).toBeTruthy();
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
    expect(ok({ ...base, parts: [base.parts[0]] })).not.toBeNull(); // 情景と暦の小さな話だけでもよい（題材の少ない候）
    expect(ok(base, "麦踏")).toBeNull(); // 72 候に無い名前
    expect(kouNoteOf("乃東生", {})).toBeNull();
  });
});

describe("72 候のすべてに話（下書き）", () => {
  const names = Object.values(KOU).flatMap((t) => t.map(([name]) => name));
  it("季節ごとのファイルは、それぞれの節気の候だけを持ち、重ならない（寒 6・春 18・夏 18・秋 18・冬 9＋冬至 3）", () => {
    const files = { KAN: KOU_NOTES_KAN, HARU: KOU_NOTES_HARU, NATSU: KOU_NOTES_NATSU, AKI: KOU_NOTES_AKI, FUYU: KOU_NOTES_FUYU };
    expect(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Object.keys(v).length]))).toEqual({ KAN: 6, HARU: 18, NATSU: 18, AKI: 18, FUYU: 9 });
    const termOf = (n: string) => Object.entries(KOU).find(([, t]) => t.some(([name]) => name === n))?.[0];
    const terms = (v: Record<string, KouNote>) => [...new Set(Object.keys(v).map(termOf))];
    expect(terms(KOU_NOTES_KAN)).toEqual(["小寒", "大寒"]);
    expect(terms(KOU_NOTES_HARU)).toEqual(["立春", "雨水", "啓蟄", "春分", "清明", "穀雨"]);
    expect(terms(KOU_NOTES_NATSU)).toEqual(["立夏", "小満", "芒種", "夏至", "小暑", "大暑"]);
    expect(terms(KOU_NOTES_AKI)).toEqual(["立秋", "処暑", "白露", "秋分", "寒露", "霜降"]);
    expect(terms(KOU_NOTES_FUYU)).toEqual(["立冬", "小雪", "大雪"]);
  });
  it("72 候のどれにも、決まりを守った話がある", () => {
    expect(names).toHaveLength(72);
    expect(names.filter((n) => !KOU_NOTES[n])).toEqual([]);
    expect(names.filter((n) => !kouNoteOk(n, KOU_NOTES[n]))).toEqual([]);
  });
  it("どの話にも暦の小さな話（由来）があり、一行目（情景）は「ころ。」で結ぶ", () => {
    expect(names.filter((n) => !KOU_NOTES[n].origin.text || KOU_NOTES[n].origin.sources.length === 0)).toEqual([]);
    expect(kouNoteOk("雪下出麦", { ...base, origin: { text: "", sources: [] } })).toBe(false);
    expect(kouNoteOk("雪下出麦", { ...base, parts: [{ ...base.parts[0], title: "冬の麦" }, base.parts[1]] })).toBe(false);
    expect(names.filter((n) => !/ころ。$/.test(KOU_NOTES[n].parts[0].text.split("\n")[0]))).toEqual([]);
  });
  it("72 候すべてに挿絵がある（文の書き直しで麋角解の挿絵が落ちたことがある）", () => {
    expect(Object.keys(KOU_NOTES).length).toBe(72);
    expect(Object.keys(KOU_NOTES).filter((n) => !KOU_NOTES[n].art)).toEqual([]);
  });
  it("挿絵の名前には、src/koyomi/art に同じ名前の絵がある（960×640 の webp）", () => {
    const withArt = names.filter((n) => KOU_NOTES[n].art);
    expect(withArt.length).toBeGreaterThanOrEqual(12);
    expect(withArt.filter((n) => !existsSync(resolve(__dirname, `../src/koyomi/art/${KOU_NOTES[n].art?.file}.webp`)))).toEqual([]);
    expect(withArt.filter((n) => !KOU_NOTES[n].art?.alt || !KOU_NOTES[n].art?.credit)).toEqual([]);
  });
  it("見出しは句点のない短い見出しで、一行目（「ころ。」）とは別の言葉。見出しどうしも重ならない", () => {
    const heads = names.map((n) => KOU_NOTES[n].head);
    expect(names.filter((n) => [...KOU_NOTES[n].head].length > HEAD_MAX)).toEqual([]);
    expect(names.filter((n) => /ころ。$/.test(KOU_NOTES[n].head))).toEqual([]);
    expect(new Set(heads).size).toBe(heads.length);
    expect(kouNoteOk("雪下出麦", { ...base, head: "" })).toBe(false);
    expect(kouNoteOk("雪下出麦", { ...base, head: "雪の下の、麦の芽。" })).toBe(false);
  });
  it("言い過ぎ・正誤を思わせる言葉を使わない（食い違う・必ず・絶対・誤り）", () => {
    const all = names.flatMap((n) => [`${n}：${KOU_NOTES[n].head}`, ...KOU_NOTES[n].parts.map((p) => `${n}：${p.title ?? ""}${p.text}`), `${n}：${KOU_NOTES[n].origin.text}`]);
    expect(all.filter((t) => /食い違|必ず|絶対|誤り|間違い/.test(t))).toEqual([]);
  });
});
