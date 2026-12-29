// 発表と実績の結論の文（shared/insights/issue.ts、提案書 14.3）。
import { describe, expect, it } from "vitest";
import { type IssueInput, issueInsights, type IssueSlot, pick, sectionLabel } from "../../shared/insights";

const s = (word: string, max: number | null, min: number | null, kind: IssueSlot["kind"] = "VPFD51"): IssueSlot => ({ word, kind, max, min });
const SLOTS = [s("7日前11時", 18, 7, "VPFW50"), s("3日前17時", 17, 6, "VPFW50"), s("前日11時", 16, 6), s("前日17時", 15, 6)];
const base: IssueInput = { when: "past", slots: SLOTS, focus: SLOTS[3], actual: { max: 15.2, min: 5.1 }, actualMaxOf: { VPFD51: 15.2, VPFW50: 15.4 }, soFar: null, changes: { temp: 2, rain: 1, pairs: 3 } };
const of = (x: IssueInput, kind: string) => issueInsights(x).find((i) => i.kind === kind)?.text;

describe("発表と実績の結論の文", () => {
  it("過ぎた日：選んだ発表は当たったか（1℃ 未満は「ほぼ予報どおり」。府県の実績は 9〜18時・0〜9時）", () => {
    expect(of(base, "issue.hit")).toBe("前日17時の発表は最高気温15.0℃・最低気温6.0℃、実績（9〜18時・0〜9時）は最高気温15.2℃・最低気温5.1℃。最高気温は予報より0.2℃高かった（ほぼ予報どおり）、最低気温は予報より0.9℃低かった（ほぼ予報どおり）。");
    expect(of({ ...base, actual: { max: 17.4, min: 4.5 } }, "issue.hit")).toBe("前日17時の発表は最高気温15.0℃・最低気温6.0℃、実績（9〜18時・0〜9時）は最高気温17.4℃・最低気温4.5℃。最高気温は予報より2.4℃高かった、最低気温は予報より1.5℃低かった。");
    // 週間の発表を選んだとき：実績は1日の値（時刻の範囲を書かない）
    expect(of({ ...base, focus: SLOTS[0], actual: { max: 15.4, min: 5.1 } }, "issue.hit")).toBe("7日前11時の発表は最高気温18.0℃・最低気温7.0℃、実績は最高気温15.4℃・最低気温5.1℃。最高気温は予報より2.6℃低かった、最低気温は予報より1.9℃低かった。");
  });
  it("値が片方しか無ければ、ある方だけ言う。どちらも無ければ言わない（当日の夕方の発表に最高気温は無い）", () => {
    expect(of({ ...base, focus: s("当日17時", null, 6), actual: { max: 15.2, min: 5.1 } }, "issue.hit")).toBe("当日17時の発表は最低気温6.0℃、実績（9〜18時・0〜9時）は最低気温5.1℃。最低気温は予報より0.9℃低かった（ほぼ予報どおり）。");
    // 先頭の1文は判断1つ（見出しの形）。発表の値と実績の値は、短い形で下に（11/30）。
    const hit = issueInsights({ ...base, actual: { max: 17.4, min: 4.5 } }).find((i) => i.kind === "issue.hit")!;
    expect(hit.head).toBe("前日17時の発表と比べて、最高気温は予報より2.4℃高かった、最低気温は予報より1.5℃低かった。");
    expect(hit.rows).toEqual([{ k: "前日17時の発表", v: "最高気温 15.0℃・最低気温 6.0℃" }, { k: "実績（9〜18時・0〜9時）", v: "最高気温 17.4℃・最低気温 4.5℃" }]);
    expect(issueInsights(base).find((i) => i.kind === "issue.hit")!.head).toBe("前日17時の発表と比べて、最高気温は予報より0.2℃高かった（ほぼ予報どおり）、最低気温は予報より0.9℃低かった（ほぼ予報どおり）。");
    // 実績が幅（府県の時間帯：毎正時の値〜日の値）：両端が同じ答えのときだけ言い、差も幅で。分かれたら言い切らない（12/20 段階 3）。
    const wide = issueInsights({ ...base, actual: { max: { lo: 12.4, hi: 12.9 }, min: { lo: 4.9, hi: 5.3 } } }).find((i) => i.kind === "issue.hit")!;
    expect(wide.head).toBe("前日17時の発表と比べて、最高気温は予報より2.1〜2.6℃低かった、最低気温は予報どおりか言い切れない。");
    expect(wide.rows?.[1]).toEqual({ k: "実績（9〜18時・0〜9時）", v: "最高気温 12.4〜12.9℃・最低気温 4.9〜5.3℃" });
    expect(of({ ...base, focus: s("当日17時", null, null) }, "issue.hit")).toBeUndefined();
    expect(of({ ...base, actual: { max: null, min: null } }, "issue.hit")).toBeUndefined();
    expect(of({ ...base, focus: null }, "issue.hit")).toBeUndefined();
  });
  it("過ぎた日：実績にいちばん近かった発表（同じ近さなら新しい発表。種類ごとの実績で比べる。3つより少なければ言わない）", () => {
    expect(of(base, "issue.closest")).toBe("9〜18時の最高気温の実績（15.2℃）にいちばん近かったのは、前日17時の発表（15.0℃）。");
    expect(of({ ...base, slots: [s("2日前17時", 15, 6), s("前日11時", 16, 6), s("前日17時", 15, 6)] }, "issue.closest")).toContain("前日17時の発表（15.0℃）");
    expect(of({ ...base, actualMaxOf: { VPFD51: 15.2, VPFW50: 17.1 } }, "issue.closest")).toBe("1日の最高気温の実績（17.1℃）にいちばん近かったのは、3日前17時の発表（17.0℃）。");
    expect(of({ ...base, slots: SLOTS.slice(2) }, "issue.closest")).toBeUndefined();
    expect(of({ ...base, when: "ahead" }, "issue.closest")).toBeUndefined();
  });
  it("最高がどの時間の物かを書く：近かった発表の行は比べた実績の範囲を、予報の幅は週間（1日）と府県（9〜18時）を分けて（12/29 渡辺さん）", () => {
    const rows = (x: IssueInput, kind: string) => issueInsights(x).find((i) => i.kind === kind)?.rows;
    expect(rows(base, "issue.closest")).toEqual([{ k: "いちばん近かった発表", v: "前日17時の発表", d: "予報 15.0℃／9〜18時の最高 15.2℃" }]);
    expect(rows({ ...base, actualMaxOf: { VPFD51: 15.2, VPFW50: 17.1 } }, "issue.closest")).toEqual([{ k: "いちばん近かった発表", v: "3日前17時の発表", d: "予報 17.0℃／1日の最高 17.1℃" }]);
    expect(rows(base, "issue.range")).toEqual([
      { k: "予報の幅（1日の最高）", v: "17.0〜18.0℃", d: "7日前11時の発表 18.0℃ → 3日前17時の発表 17.0℃" },
      { k: "予報の幅（9〜18時の最高）", v: "15.0〜16.0℃", d: "前日11時の発表 16.0℃ → 前日17時の発表 15.0℃" },
    ]);
    // 片方の種類しか無ければ1行。変わらなければ「のまま」、発表が1つだけなら値だけ。
    expect(rows({ ...base, slots: [s("2日前11時", 16, 6), s("前日11時", 16, 6)] }, "issue.range")).toEqual([{ k: "予報の幅（9〜18時の最高）", v: "16.0℃のまま", d: "2日前11時の発表から" }]);
    expect(rows({ ...base, slots: SLOTS.slice(1) }, "issue.range")?.[0]).toEqual({ k: "予報の幅（1日の最高）", v: "17.0℃", d: "3日前17時の発表" });
  });
  it("今日：ここまでの実績と選んだ発表。15時より前は言わない", () => {
    const today: IssueInput = { ...base, when: "today", actual: null, actualMaxOf: {}, focus: s("当日5時", 16, 6), soFar: { upTo: 20, max: 15.2 } };
    expect(of(today, "issue.soFar")).toBe("20時までの実績は最高気温15.2℃。当日5時の発表（16.0℃）より0.8℃低い（ほぼ同じ）。");
    expect(of({ ...today, soFar: { upTo: 20, max: 14.0 } }, "issue.soFar")).toBe("20時までの実績は最高気温14.0℃。当日5時の発表（16.0℃）より2.0℃低い。");
    expect(of({ ...today, soFar: { upTo: 11, max: 12 } }, "issue.soFar")).toBeUndefined();
    expect(of(today, "issue.hit")).toBeUndefined();
  });
  it("予報がどう動いてきたか：先の日は「動いている」、過ぎた日は「動いた」。変わらなければ「のまま」", () => {
    expect(of({ ...base, when: "ahead" }, "issue.range")).toBe("9〜18時の最高気温の予報は、前日11時の発表の16.0℃から前日17時の発表の15.0℃まで、15.0〜16.0℃の間で動いている。");
    expect(of(base, "issue.range")).toBe("9〜18時の最高気温の予報は、前日11時の発表の16.0℃から前日17時の発表の15.0℃まで、15.0〜16.0℃の間で動いた。");
    expect(of({ ...base, when: "ahead", slots: [s("2日前11時", 16, 6), s("前日11時", 16, 6)] }, "issue.range")).toBe("9〜18時の最高気温の予報は、2日前11時の発表から16.0℃のまま。");
    // 先の日：週間の発表しか無ければ1日の最高で言い、下に添える行は無い。府県の発表が1つだけなら、その値だけ言う（12/29 渡辺さん）。
    const ahead = (slots: IssueSlot[]) => issueInsights({ ...base, when: "ahead", actual: null, slots }).find((i) => i.kind === "issue.range")!;
    const weekly = ahead(SLOTS.slice(0, 2));
    expect([weekly.text, weekly.head, weekly.rows]).toEqual(["1日の最高気温の予報は、7日前11時の発表の18.0℃から3日前17時の発表の17.0℃まで、17.0〜18.0℃の間で動いている。", undefined, undefined]);
    const mixed = ahead(SLOTS.slice(0, 3));
    expect([mixed.head, mixed.rows?.map((r) => `${r.k} ${r.v}`)]).toEqual(["9〜18時の最高気温の予報は、前日11時の発表で16.0℃。", ["予報の幅（1日の最高） 17.0〜18.0℃"]]);
    expect(of({ ...base, slots: [SLOTS[3]] }, "issue.range")).toBeUndefined();
  });
  it("変わった回数：比べる材料が無いとき・1度も変わっていないときは言わない", () => {
    expect(of(base, "issue.changes")).toBe("同じ種類の発表どうしで比べると、気温の予報は2回、雨の予報は1回変わった。");
    expect(of({ ...base, when: "ahead", changes: { temp: 0, rain: 2, pairs: 3 } }, "issue.changes")).toBe("同じ種類の発表どうしで比べると、雨の予報は2回変わっている。");
    expect(of({ ...base, changes: { temp: 0, rain: 0, pairs: 3 } }, "issue.changes")).toBeUndefined();
    expect(of({ ...base, changes: { temp: 2, rain: 0, pairs: 0 } }, "issue.changes")).toBeUndefined();
  });
  it("先頭はその日の種類の結論。残りは「発表を通して見ると」", () => {
    const p = pick(issueInsights(base), "issue");
    expect(p.lead?.kind).toBe("issue.hit");
    expect(p.sections.map((x) => [x.section, x.items.map((i) => i.kind)])).toEqual([["issue", ["issue.closest", "issue.range", "issue.changes"]]]);
    expect(sectionLabel("issue", false)).toBe("発表を通して見ると");
    expect(pick(issueInsights({ ...base, when: "ahead", actual: null }), "issue").lead?.kind).toBe("issue.range");
    // 発表が無い日：何も言わない
    expect(pick(issueInsights({ ...base, slots: [], focus: null, changes: { temp: 0, rain: 0, pairs: 0 } }), "issue")).toEqual({ lead: null, sections: [] });
  });
  it("文に出る数字は、どれも材料の値（facts か発表の値）", () => {
    for (const i of issueInsights(base)) {
      const nums = (i.text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
      // 9・18・0 は気象庁の範囲の時刻（「実績（9〜18時・0〜9時）」、docs/time-bands.md 2章）。
      const ok = new Set([15, 6, 15.2, 5.1, 18, 7, 17, 16, 11, 3, 2, 1, 0.9, 0.2, 9, 0]);
      for (const n of nums) expect(ok.has(n), `${i.kind}: ${n}`).toBe(true);
    }
  });
});
