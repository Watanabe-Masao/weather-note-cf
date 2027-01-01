// 日付を選んだ比べ方（カスタム）と個別は、その日かぎり（12/20 渡辺さん「その日かぎりにする」）。決まった比べ方は日をまたいで覚える。
// きっかけ：Safari に前に選んだ「379日前」が残り、何日たっても今日のページが 2025/12/6 と比べていた。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { LINE_OFF } from "../../src/lineup";
import { savedRule, toSaved, type ViewState } from "../../src/state";

const view = (o: Partial<ViewState>) => ({ station: "47893", target: "2026-12-20", compare: "2025-12-20", linked: true, mode: "sameDate", offset: -364, metric: "temp", sun: true, single: false, line: LINE_OFF, ...o }) as ViewState;

describe("比べ方の保存：日付の指定と個別はその日かぎり", () => {
  it("決まった比べ方（前年の同じ曜日）は、次の日もそのまま", () => {
    const s = toSaved(view({ mode: "sameWeekday" }), "2026-12-20", {});
    expect(s.pick).toBeUndefined();
    expect(savedRule(s, "2026-12-21")).toEqual({ linked: true, mode: "sameWeekday", offset: -364 });
  });
  it("日付を選んだ（カスタム −379）：その日は 379日前のまま", () => {
    const s = toSaved(view({ mode: "custom", offset: -379 }), "2026-12-20", { linked: true, mode: "sameWeekday", offset: -364 });
    expect(savedRule(s, "2026-12-20")).toMatchObject({ linked: true, mode: "custom", offset: -379 });
  });
  it("日付を選んだ（カスタム −379）：次の日は、前に使っていた決まった比べ方（前年の同じ曜日）に戻る", () => {
    const s = toSaved(view({ mode: "custom", offset: -379 }), "2026-12-20", { linked: true, mode: "sameWeekday", offset: -364 });
    const r = savedRule(s, "2026-12-21");
    expect(`${r.linked} ${r.mode} ${r.offset}`).toBe("true sameWeekday -364");
  });
  it("個別（比べる日 2025/12/6）：その日は 12/6、次の日は決まった比べ方に戻る", () => {
    const s = toSaved(view({ linked: false, mode: "custom", offset: -379, compare: "2025-12-06" }), "2026-12-20", { linked: true, mode: "yesterday", offset: -1 });
    expect(savedRule(s, "2026-12-20")).toEqual({ linked: false, mode: "custom", offset: -379, compare: "2025-12-06" });
    expect(savedRule(s, "2026-12-21")).toEqual({ linked: true, mode: "yesterday", offset: -1 });
  });
  it("前の版の保存にカスタムが残っていたら（Safari の形）、既定（前年の同じ日付）に戻す", () => {
    const r = savedRule({ linked: true, mode: "custom", offset: -379 }, "2026-12-21");
    expect(`${r.linked} ${r.mode} ${r.offset}`).toBe("true sameDate -364");
    expect(savedRule({ linked: false, mode: "lastWeek", offset: 0 }, "2026-12-21")).toEqual({ linked: true, mode: "sameDate", offset: -364 });
  });
  it("日付を選んだ日を 2 回続けて保存しても、前の決まった比べ方は消えない", () => {
    const a = toSaved(view({ mode: "custom", offset: -379 }), "2026-12-20", { linked: true, mode: "lastWeek", offset: 0 });
    const b = toSaved(view({ mode: "custom", offset: -10 }), "2026-12-20", a);
    expect(savedRule(b, "2026-12-21")).toEqual({ linked: true, mode: "lastWeek", offset: 0 });
  });
});

describe("並べるの保存：開いていたかと、決まった比べ方だけ（1/1）", () => {
  const line = (o: Partial<ViewState["line"]>) => view({ line: { ...LINE_OFF, on: true, ...o } });
  it("一度も開いていなければ書かない。開いたら、比べるの選びとは別に残る", () => {
    expect(toSaved(view({}), "2026-12-20", {}).lineup).toBeUndefined();
    const s = toSaved(line({ mode: "lastWeek", k: 3 }), "2026-12-20", {});
    expect([s.lineup, s.mode]).toEqual([{ on: true, mode: "lastWeek" }, "sameDate"]);
  });
  it("「日付を選ぶ」は残さず、前の決まった比べ方を残す", () => {
    expect(toSaved(line({ mode: "custom" }), "2026-12-20", { lineup: { on: true, mode: "yesterday" } }).lineup).toEqual({ on: true, mode: "yesterday" });
  });
});
