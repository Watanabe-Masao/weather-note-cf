// 発表と実績の主役の表（IssueTable、12/19 渡辺さん「B」）：列＝予報を出した日（その日のいちばん新しい発表）、右端＝実績（渡したときだけ）。
// ▲▼は前の日の発表から。種類が違う発表は別の値なので比べない。実績は、いちばん新しい発表の種類の値。無い値を数にしない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../shared/forecastHistoryModel";
import { issueDays, IssueTable } from "../../src/ui/forecastHistory/IssueTable";

const val = (v: number) => ({ s: "value", v, entry: {} }) as never;
const slot = (kind: Slot["kind"], at: string, lead: number, max: number | null, min: number | null, pop: number | null = null): Slot => ({
  key: `${kind}@${at}`,
  kind,
  at,
  regular: true,
  lead,
  state: "ok",
  shown: null,
  copies: [],
  values: {
    weather: { s: "none", entry: {} },
    popDay: kind === "VPFW50" && pop != null ? val(pop) : null,
    pop6: kind === "VPFD51" && pop != null ? [val(pop), val(pop - 10)] : [],
    max: max == null ? null : val(max),
    min: min == null ? null : val(min),
  } as never,
  changed: new Set(),
  failures: [],
});
const SLOTS = [
  slot("VPFW50", "2026-11-06T11:00:00+09:00", 3, 27, 19, 50),
  slot("VPFW50", "2026-11-07T11:00:00+09:00", 2, 26, 19, 30),
  slot("VPFW50", "2026-11-07T17:00:00+09:00", 2, 25, 19, 40),
  slot("VPFD51", "2026-11-08T17:00:00+09:00", 1, 23, 17, 40),
  slot("VPFD51", "2026-11-09T05:00:00+09:00", 0, 22, 17, 20),
  slot("VPFD51", "2026-11-09T17:00:00+09:00", 0, null, null, 10),
];
const draw = (props: Partial<Parameters<typeof IssueTable>[0]> = {}) => renderToStaticMarkup(createElement(IssueTable, { slots: SLOTS, label: "x", ...props }));
const col = (s: string, lead: number) => s.split('class="issue-col').find((c) => c.includes(`data-lead="${lead}"`)) ?? "";
const cell = (c: string, f: string) => c.split('class="issue-v"').find((x) => x.startsWith(` data-f="${f}"`)) ?? "";

describe("発表と実績の主役の表（IssueTable）", () => {
  it("列は出した日ごとに 1 つ。値は、その日のうち値を持ついちばん新しい発表のもの", () => {
    const days = issueDays(SLOTS);
    expect(days.map((d) => d.lead)).toEqual([3, 2, 1, 0]);
    expect(days[1].cells.max.v).toBe(25);
    // 当日 17 時の発表は最高・最低を持たない：5 時の値を残し、降水確率は 17 時の値。
    expect(days[3].cells.max.v).toBe(22);
    expect(days[3].cells.pop.v).toBe(10);
  });
  it("▲▼は前の日の発表から変わった向き。同じ値と、種類が違う発表の間には付けない", () => {
    const s = draw();
    expect(cell(col(s, 2), "max")).toContain('data-move="down"');
    expect(cell(col(s, 2), "min")).not.toContain("data-move");
    expect(cell(col(s, 2), "pop")).toContain('data-move="down"');
    // 2 日前は週間、前日は府県：別の値なので、下がっていても印は付けない。
    expect(cell(col(s, 1), "max")).not.toContain("data-move");
    expect(cell(col(s, 1), "min")).not.toContain("data-move");
    expect(cell(col(s, 0), "max")).toContain('data-move="down"');
    expect(cell(col(s, 0), "pop")).toContain('data-move="down"');
  });
  it("実績を渡さない（今日・先の日）ときは、実績の列を描かない", () => {
    const s = draw();
    expect(s).not.toContain("data-actual");
    expect(s).not.toContain("実績");
    expect(s).not.toContain("1.3fr");
  });
  it("実績の列は、いちばん新しい発表の種類の値と雨の量。無い値は数にしない", () => {
    const s = draw({ actual: (k) => (k === "VPFD51" ? { max: 20.3, min: null } : { max: 21, min: 11.2 }), rain: 0 });
    const a = s.split("data-actual")[1];
    expect(s).toContain("1.3fr");
    expect(cell(a, "max")).toContain("<b>20.3</b>");
    expect(cell(a, "min")).not.toContain("<b>");
    expect(cell(a, "min")).not.toContain("11.2");
    expect(cell(a, "rain")).toMatch(/<b>0\.0<\/b><i class="issue-move"><small>mm<\/small>/);
  });
  it("降水確率は数で書く（棒にしない）。値のある発表が 1 つも無ければ、何も描かない", () => {
    const s = draw();
    expect(cell(col(s, 3), "pop")).toMatch(/<b>50<small>%<\/small><\/b>/);
    expect(s).not.toContain("<rect");
    expect(draw({ slots: [] })).toBe("");
  });
});
