// 開いたまま日付が変わったとき（12/14 渡辺さん b）：最後に選んでいた対象日が前の今日なら新しい今日へ。今日でない日は動かさない。
// 連動なら比べる日は今の比べ方で一緒に動き、個別なら比べる日は動かさない。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { matchDate } from "../../src/compare";
import { rollover, type ViewState } from "../../src/state";

const base = { station: "47893", metric: "temp", sun: false, single: false } as unknown as ViewState;
const shown = (v: ViewState) => (v.linked ? matchDate(v.target, v.mode, v.offset) : v.compare);
const OLD = "2026-12-13";
const NEW = "2026-12-14";

describe("開いたまま日付が変わったとき（12/14 渡辺さん b）", () => {
  it("今日を見ていた・連動（1 週前）：対象日は 12/14、比べる日は 12/7 に一緒に動く", () => {
    const v = rollover({ ...base, target: OLD, compare: "2026-12-06", linked: true, mode: "lastWeek", offset: 0 }, OLD, NEW);
    expect(`${v.target} ${shown(v)}`).toBe("2026-12-14 2026-12-07");
  });
  it("今日を見ていた・個別：対象日だけ 12/14、比べる日は 11/30 のまま", () => {
    const v = rollover({ ...base, target: OLD, compare: "2026-11-30", linked: false, mode: "custom", offset: -13 }, OLD, NEW);
    expect(`${v.target} ${shown(v)}`).toBe("2026-12-14 2026-11-30");
  });
  it("過去の日（12/10）を選んでいた：何も動かさない", () => {
    const v0 = { ...base, target: "2026-12-10", compare: "2026-12-03", linked: true, mode: "lastWeek", offset: 0 } as ViewState;
    expect(rollover(v0, OLD, NEW)).toBe(v0);
  });
  it("先の日（12/15）を選んでいた：何も動かさない（12/15 は新しい今日の明日）", () => {
    const v0 = { ...base, target: "2026-12-15", compare: "2026-12-08", linked: true, mode: "lastWeek", offset: 0 } as ViewState;
    expect(rollover(v0, OLD, NEW).target).toBe("2026-12-15");
  });
  it("日付が変わっていなければ何もしない", () => {
    const v0 = { ...base, target: OLD, compare: "2026-12-06", linked: true, mode: "lastWeek", offset: 0 } as ViewState;
    expect(rollover(v0, OLD, OLD)).toBe(v0);
  });
});
