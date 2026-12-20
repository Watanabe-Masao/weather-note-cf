// 発表と実績の主役の表（IssueTable、12/19 渡辺さん「B」）：列＝予報を出した日（その日のいちばん新しい発表）、右端＝実績（渡したときだけ）。
// ▲▼は前の日の発表から、比べの答え（shared/forecastCompare.ts）が「比べられる」で相手が 1 日前のときだけ（外部レビュー FH01〜03・08、CT10・19・20）。実績は、いちばん新しい発表の種類の値。無い値を数にしない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../shared/forecastHistoryModel";
import { issueDayGroups } from "../../shared/forecastCompare";
import { IssueTable, moveOf } from "../../src/ui/forecastHistory/IssueTable";

const val = (v: number) => ({ s: "value", v, entry: {} }) as never;
type Pop = number | (number | null)[] | null;
const slot = (kind: Slot["kind"], at: string, lead: number, max: number | null, min: number | null, pop: Pop = null, state: Slot["state"] = "ok"): Slot => ({
  key: `${kind}@${at}`,
  kind,
  at,
  regular: true,
  lead,
  state,
  shown: null,
  copies: [],
  values:
    state !== "ok"
      ? null
      : ({
          weather: { s: "none", entry: {} },
          popDay: kind === "VPFW50" && typeof pop === "number" ? val(pop) : null,
          // 府県：6 時間ごと 4 つ。null＝発表より前の時間帯（対象外）。
          pop6: kind === "VPFD51" && Array.isArray(pop) ? pop.map((q) => (q == null ? null : val(q))) : [],
          max: max == null ? null : val(max),
          min: min == null ? null : val(min),
        } as never),
  changed: new Set(),
  failures: [],
});
const SLOTS = [
  slot("VPFW50", "2026-11-06T11:00:00+09:00", 3, 27, 19, 50),
  slot("VPFW50", "2026-11-07T11:00:00+09:00", 2, 26, 19, 30),
  slot("VPFW50", "2026-11-07T17:00:00+09:00", 2, 25, 19, 40),
  slot("VPFD51", "2026-11-08T05:00:00+09:00", 1, 24, 17, [30, 30, 40, 40]),
  slot("VPFD51", "2026-11-08T17:00:00+09:00", 1, 23, 17, [20, 30, 40, 30]),
  slot("VPFD51", "2026-11-09T05:00:00+09:00", 0, 22, 17, [null, 20, 20, 10]),
  slot("VPFD51", "2026-11-09T17:00:00+09:00", 0, null, null, [null, null, null, 10]),
];
const AT = { day: "2026-11-09", station: "47893" };
const draw = (props: Partial<Parameters<typeof IssueTable>[0]> = {}) => renderToStaticMarkup(createElement(IssueTable, { slots: SLOTS, label: "x", ...AT, ...props }));
const col = (s: string, lead: number) => s.split('class="issue-col').find((c) => c.includes(`data-lead="${lead}"`)) ?? "";
const cell = (c: string, f: string) => c.split('class="issue-v"').find((x) => x.startsWith(` data-f="${f}"`)) ?? "";

describe("発表と実績の主役の表（IssueTable）", () => {
  it("列は出した日ごとに 1 つ。値は、項目ごとに、その日のうち値を持ついちばん新しい発表のもの", () => {
    const s = draw();
    expect([3, 2, 1, 0].every((l) => col(s, l) !== "")).toBe(true);
    expect(cell(col(s, 2), "max")).toContain("<b>25</b>");
    // 当日 17 時の発表は最高・最低を持たない：5 時の値を残し、降水確率は 17 時の値。
    expect(cell(col(s, 0), "max")).toContain("<b>22</b>");
    expect(cell(col(s, 0), "pop")).toContain("<b>10<small>%</small></b>");
  });
  it("▲▼は前の日の発表から。同じ値、種類が違う発表の間、時間帯が違う降水確率には付けない", () => {
    const s = draw();
    expect(cell(col(s, 2), "max")).toContain('data-move="down"');
    expect(cell(col(s, 2), "min")).not.toContain("data-move");
    expect(cell(col(s, 2), "pop")).toContain('data-move="down"');
    // 2 日前は週間、前日は府県：別の値なので、下がっていても印は付けない。
    expect(cell(col(s, 1), "max")).not.toContain("data-move");
    expect(cell(col(s, 1), "min")).not.toContain("data-move");
    expect(cell(col(s, 1), "pop")).not.toContain("data-move");
    expect(cell(col(s, 0), "max")).toContain('data-move="down"');
    // 前日は 0〜24時の最大 40、当日は 18〜24時だけの 10：時間帯が違うので印は付けず、時間帯を添える（FH02）。
    expect(cell(col(s, 0), "pop")).not.toContain("data-move");
    expect(cell(col(s, 0), "pop")).toContain("<small>18時〜</small>");
    expect(cell(col(s, 1), "pop")).not.toContain("data-band");
  });
  it("印が無いわけを言える（吹き出しの文）", () => {
    const g = issueDayGroups(SLOTS, AT);
    expect(moveOf(g, 0, "max")).toEqual({ mark: null, why: null });
    expect(moveOf(g, 1, "min").why).toBe("前の日の発表と同じ値です");
    expect(moveOf(g, 2, "max").why).toContain("週間予報");
    expect(moveOf(g, 3, "pop").why).toContain("0〜24時");
    expect(moveOf(g, 3, "max")).toEqual({ mark: "down", why: "前の日の発表より下がりました" });
  });
  it("記録の無い日は、列を消さずに言葉で出す。その次の日には印を付けない（FH03）", () => {
    const gap = [SLOTS[0], slot("VPFW50", "2026-11-07T11:00:00+09:00", 2, null, null, null, "missing"), slot("VPFW50", "2026-11-08T11:00:00+09:00", 1, 20, 15, 10)];
    const s = draw({ slots: gap });
    expect(col(s, 2)).toContain("記録なし");
    expect(col(s, 2)).not.toContain("<b>");
    expect(col(s, 1)).not.toContain("data-move");
    expect(moveOf(issueDayGroups(gap, AT), 2, "max").why).toContain("記録が無い");
    // 取れなかった日は、そのわけの言葉で。
    expect(col(draw({ slots: [SLOTS[0], slot("VPFW50", "2026-11-07T11:00:00+09:00", 2, null, null, null, "failed"), gap[2]] }), 2)).toContain("取れなかった");
  });
  it("記録の始まりより前の日は列にしない", () => {
    const s = draw({ slots: [slot("VPFW50", "2026-11-05T11:00:00+09:00", 4, null, null, null, "missing"), ...SLOTS] });
    expect(col(s, 4)).toBe("");
    expect(col(s, 3)).not.toBe("");
  });
  it("上の見出しは発表の種類。数は押せる", () => {
    const s = draw();
    expect(s).toContain("週間予報");
    expect(s).toContain("府県予報");
    expect(cell(col(s, 0), "max")).toContain('aria-label="最高 22"');
    expect(s).toMatch(/<button type="button" class="issue-v" data-f="max"/);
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
