// 今日のページの比較日を押して選ぶ（12/20 渡辺さん「ここをタップすると比較日が選べるように」）：今日を基に決める。
// 比べるの画面で別の日（対象日）を見ていても、今日のページの相手は選んだ日になる。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { matchDate } from "../../src/compare";
import { todayPick, type ViewState } from "../../src/state";

const TODAY = "2026-12-20";
const base = { station: "47893", target: TODAY, compare: "2025-12-20", linked: true, mode: "sameDate", offset: -364, metric: "temp", sun: true, single: false } as ViewState;
const partnerOfToday = (v: ViewState) => (v.linked ? matchDate(TODAY, v.mode, v.offset) : null);

describe("今日のページで比較日を選ぶ", () => {
  it("2025/12/6 を選ぶ：今日の相手は 2025/12/6（カスタム −379）", () => {
    const v = todayPick(base, TODAY, { date: "2025-12-06" });
    expect(`${v.mode} ${v.offset} ${partnerOfToday(v)}`).toBe("custom -379 2025-12-06");
  });
  it("比べるの画面で 12/1 を見ていても、相手は今日から数える（12/1 から数えない）", () => {
    const v = todayPick({ ...base, target: "2026-12-01" }, TODAY, { date: "2025-12-06" });
    expect(partnerOfToday(v)).toBe("2025-12-06");
  });
  it("前の日（12/19）を選ぶ：決まった比べ方「1日前」の名前になる", () => {
    const v = todayPick(base, TODAY, { date: "2026-12-19" });
    expect(`${v.linked} ${v.mode}`).toBe("true yesterday");
  });
  it("個別のときに決まった比べ方（前年の同じ曜日）を選ぶ：連動にして、相手は 2025/12/21", () => {
    const v = todayPick({ ...base, linked: false, mode: "custom", compare: "2025-12-06" }, TODAY, { mode: "sameWeekday" });
    expect(`${v.linked} ${v.mode} ${partnerOfToday(v)}`).toBe("true sameWeekday 2025-12-21");
  });
});
