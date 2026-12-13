// 連動と個別の切り替え（比べの台帳 C17、12/13 段2 に足した 7 つの 6：外部の w05「連動に戻したときの組み合わせに単体の試験が無い」）。
// 答えは手で書いた：12/10 と 11/30（10 日前）を個別で見ている → 連動にしても比べる日は 11/30 のまま（カスタムの間隔 −10）。
import { describe, expect, it } from "vitest";
import { matchDate } from "../../src/compare";
import { type ViewState, withLinked } from "../../src/state";

const base = { station: "47893", metric: "temp", sun: false, single: false } as unknown as ViewState;
const shown = (v: ViewState) => (v.linked ? matchDate(v.target, v.mode, v.offset) : v.compare);

describe("連動と個別の切り替え（C17）", () => {
  it("個別から連動へ：画面の 2 日をそのまま保つ（12/10 と 11/30 → カスタムの間隔 −10、比べる日 11/30）", () => {
    const v = withLinked({ ...base, target: "2026-12-10", compare: "2026-11-30", linked: false, mode: "lastWeek", offset: 0 }, true);
    expect(v.linked).toBe(true);
    expect(`${v.mode} ${v.offset} ${shown(v)}`).toBe("custom -10 2026-11-30");
  });
  it("個別から連動へ：2 日がプリセットに当たれば、その名前のまま（12/10 と 12/9 → 前日）", () => {
    const v = withLinked({ ...base, target: "2026-12-10", compare: "2026-12-09", linked: false, mode: "custom", offset: -30 }, true);
    expect([v.mode, shown(v)]).toEqual(["yesterday", "2026-12-09"]);
  });
  it("連動から個別へ：今の決まりで比べる日を決める（1 週前 → 12/3）", () => {
    const v = withLinked({ ...base, target: "2026-12-10", compare: "2020-01-01", linked: true, mode: "lastWeek", offset: 0 }, false);
    expect([v.linked, v.compare]).toEqual([false, "2026-12-03"]);
  });
});
