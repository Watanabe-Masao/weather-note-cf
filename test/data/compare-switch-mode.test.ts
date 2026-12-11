// 決まり 17（外の審査 R-04、11/24 渡辺さん）：比べ方を替えても対象日は動かさない。比較日だけが替わる。
// 期待値は固定の答え（日付を手で書く。matchDate から作らない）。
import { describe, expect, it } from "vitest";
import { compareGap, type CompareMode, switchMode } from "../../src/compare";

const start = { target: "2026-12-12", linked: true, mode: "sameDate" as CompareMode, offset: 0, compare: "2025-12-12" };

describe("比べ方を替えても対象日は動かさない（switchMode）", () => {
  it("どの比べ方に替えても、対象日は 2026-12-12 のまま。比較日は固定の答え", () => {
    const modes: CompareMode[] = ["yesterday", "lastWeek", "nextWeek", "sameDate", "sameWeekday"];
    const got = modes.map((m) => {
      const v = switchMode(start, m);
      return `${m}:${v.target}→${v.compare}`;
    });
    expect(got.join(" ")).toBe(
      "yesterday:2026-12-12→2026-12-11 lastWeek:2026-12-12→2026-12-05 nextWeek:2026-12-12→2026-12-19 sameDate:2026-12-12→2025-12-12 sameWeekday:2026-12-12→2025-12-13",
    );
  });

  it("カスタムへ替えると、いま見えている比較日の間隔を引き継ぐ（前日 → −1 日）", () => {
    const v = switchMode(switchMode(start, "yesterday"), "custom");
    expect(`${v.target} ${v.compare} ${v.offset}`).toBe("2026-12-12 2026-12-11 -1");
  });

  it("2/29 の前年の同じ日付は無い：対象日は動かさず、比較日は前のまま、理由は compareGap が出す", () => {
    const leap = { ...start, target: "2028-02-29", compare: "2028-02-22", mode: "lastWeek" as CompareMode };
    const v = switchMode(leap, "sameDate");
    expect(`${v.target} ${v.compare} ${v.mode}`).toBe("2028-02-29 2028-02-22 sameDate");
  });

  it("翌週が取れる範囲の外なら、対象日は動かさず、比較の側に理由", () => {
    const v = switchMode({ ...start, target: "2026-12-20" }, "nextWeek");
    expect(`${v.target} ${v.compare} ${compareGap(v.compare, v.mode, "2026-12-21")}`).toBe("2026-12-20 2026-12-27 1週後の予報がまだありません");
  });
});
