import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Insight, Picked } from "../../shared/insights";
import { InsightList } from "../../src/ui/InsightList";
import { emphParts, isReworded, leadNoteShown, leadRowsShown, leadUsesHead, listEmpty, sayText, sentenceItems } from "../../src/insightListRead";

// まとめの文（気づき）の並べ方の決める所（段1 比べ、rd-1a）。12/12 に InsightList の中から移しただけ。
// 変種：何も無い・先頭だけ・短い形・見出しの形が無い・言い回しが一部だけ・「元の文を見る」。

const ins = (kind: string, text: string, more: Partial<Insight> = {}): Insight => ({ kind, section: "back", score: 1, text, ...more }) as Insight;
const lead = ins("pair.sky", "11/10 は、くもりでした（今日は晴れ）。", { section: "day", head: "くもり" });
const a = ins("pair.temp", "最高は 2.0℃ 高い。");
const b = ins("pair.rain", "雨なし。", { rows: [{ k: "降水", v: "雨なし" }] } as Partial<Insight>);
const picked: Picked = { lead, sections: [{ section: "back", items: [a, b] }] };
const NORMAL = { leadOnly: false, compact: false };
const COMPACT = { leadOnly: false, compact: true };
const LEAD = { leadOnly: true, compact: false };

describe("出す文", () => {
  it("先頭も区切りも無ければ何も出さない", () => {
    expect(listEmpty({ lead: null, sections: [] })).toBe(true);
    expect(listEmpty({ lead: null, sections: [{ section: "back", items: [a] }] })).toBe(false);
    expect(listEmpty({ lead, sections: [] })).toBe(false);
  });
  it("文で出す候補：ふつうは全部、先頭だけなら先頭、短い形なら短い形の行がある候補を除く", () => {
    expect(sentenceItems(picked, NORMAL).map((i) => i.kind)).toEqual(["pair.sky", "pair.temp", "pair.rain"]);
    expect(sentenceItems(picked, LEAD).map((i) => i.kind)).toEqual(["pair.sky"]);
    expect(sentenceItems(picked, COMPACT).map((i) => i.kind)).toEqual(["pair.sky", "pair.temp"]);
  });
  it("先頭が無いとき（欠け）も、区切りの文はそのまま", () => {
    expect(sentenceItems({ lead: null, sections: picked.sections }, NORMAL).map((i) => i.kind)).toEqual(["pair.temp", "pair.rain"]);
  });
});

describe("AI の言い回し", () => {
  const ai = new Map([[a.text, "最高は 2.0℃ 高めでした。"]]);
  it("文で出している所のどれかに言い回しがあれば使う。無ければ使わない", () => {
    expect(isReworded(ai, sentenceItems(picked, NORMAL))).toBe(true);
    expect(isReworded(ai, sentenceItems(picked, LEAD))).toBe(false); // 先頭だけなら、その文に言い回しが無い
    expect(isReworded(null, sentenceItems(picked, NORMAL))).toBe(false);
    expect(isReworded(new Map(), sentenceItems(picked, NORMAL))).toBe(false);
  });
  it("言い回しのある文だけ替え、無い文は元のまま。「元の文を見る」なら元の文", () => {
    expect(sayText(a.text, ai, true, false)).toBe("最高は 2.0℃ 高めでした。");
    expect(sayText(lead.text, ai, true, false)).toBe(lead.text);
    expect(sayText(a.text, ai, true, true)).toBe(a.text);
    expect(sayText(a.text, ai, false, false)).toBe(a.text);
  });
});

describe("先頭の行", () => {
  it("短い形・先頭だけのときは見出しの形。見出しの形が無ければ文", () => {
    expect(leadUsesHead(lead, COMPACT)).toBe(true);
    expect(leadUsesHead(lead, LEAD)).toBe(true);
    expect(leadUsesHead(lead, NORMAL)).toBe(false);
    expect(leadUsesHead({ ...lead, head: undefined }, COMPACT)).toBe(false);
  });
  it("条件の添え書きは、見出しの形で出していて、短い形の値の行が無いときだけ", () => {
    const withNote = { ...lead, note: "（12/8 までで）" };
    expect(leadNoteShown(withNote, LEAD)).toBe(true);
    expect(leadNoteShown(withNote, COMPACT)).toBe(true);
    expect(leadNoteShown({ ...withNote, rows: [{ k: "空", v: "くもり" }] } as Insight, COMPACT)).toBe(false);
    expect(leadNoteShown(withNote, NORMAL)).toBe(false);
    expect(leadNoteShown(lead, LEAD)).toBe(false); // 条件が無い
  });
  it("元の値の行は、短い形で見出しの形と値の行があるときだけ", () => {
    const withRows = { ...lead, rows: [{ k: "空", v: "くもり" }] } as Insight;
    expect(leadRowsShown(withRows, COMPACT)).toBe(true);
    expect(leadRowsShown(withRows, LEAD)).toBe(false);
    expect(leadRowsShown(lead, COMPACT)).toBe(false);
  });
});

describe("太くする所（emphParts）", () => {
  it("数字と単位・符号・範囲、「雨なし」を拾う（奇数番目）", () => {
    expect(emphParts("最高は +2.0℃、雨は 3mm")).toEqual(["最高は ", "+2.0℃", "、雨は ", "3mm", ""]);
    expect(emphParts("−1.5〜2.0℃")).toEqual(["", "−1.5〜2.0℃", ""]);
    expect(emphParts("雨なし")).toEqual(["", "雨なし", ""]);
    expect(emphParts("日照 5時間・2回・3日")).toEqual(["日照 ", "5時間", "・", "2回", "・", "3日", ""]);
  });
  it("数字が無ければそのまま 1 つ", () => {
    expect(emphParts("くもり")).toEqual(["くもり"]);
  });
});

// 部品そのもの（src/ui/InsightList.tsx）：決める所の結果どおりに描くか。

describe("InsightList の描き方", () => {
  const html = (props: Partial<Parameters<typeof InsightList>[0]>) =>
    renderToStaticMarkup(createElement(InsightList, { picked, today: false, label: "比較日のまとめ", ...props }));
  it("先頭も区切りも無ければ何も描かない", () => {
    expect(html({ picked: { lead: null, sections: [] } })).toBe("");
  });
  it("短い形では、先頭は見出しの形、短い形の行がある候補は値の行で、数字・「雨なし」は太く", () => {
    const h = html({ compact: true });
    expect(h).toContain('<p class="insight-lead">くもり</p>');
    expect(h).toContain("<b>雨なし</b>");
    expect(h).toContain("最高は 2.0℃ 高い。"); // 文で出す候補は文のまま（太くしない）
  });
  it("言い回しがあれば AI の印と「元の文を見る」。無ければ出さない", () => {
    expect(html({ ai: new Map([[a.text, "最高は 2.0℃ 高めでした。"]]) })).toContain("最高は 2.0℃ 高めでした。");
    expect(html({ ai: new Map([[a.text, "x"]]) })).toContain("元の文を見る");
    expect(html({})).not.toContain("insight-ai");
  });
  it("「元の文を見る」の状態を呼ぶ側が持つときは、それに従う", () => {
    expect(html({ ai: new Map([[a.text, "言い換え"]]), rule: true })).toContain(a.text);
  });
  it("先頭だけのときは、区切りを描かない", () => {
    expect(html({ leadOnly: true })).not.toContain("insight-sections");
  });
});
