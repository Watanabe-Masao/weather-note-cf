// 層の決まりの見張り（決まりの一覧は rules.ts、当てる範囲は scope.ts、壊して確かめた記録は breaks.ts）。
// 赤い決まりの一覧が、これから直す所の一覧になる。例外の一覧で緑にしない（2026-12-23 渡辺さん「守らないと実装が通らない形に」）。
import { describe, expect, it } from "vitest";
import { ENTRIES, SCOPE_NAME, STOP } from "./scope";
import { RULES, realSources, textLine, violationsOf, worldOf } from "./rules";

const world = worldOf(realSources());

describe("見張りの前提", () => {
  it("画面の入口と、たどるのを止めるファイルが実在する", () => {
    for (const f of [...ENTRIES.today, ...ENTRIES.except, ...ENTRIES.outside, ...STOP]) expect(world.src.has(f), f).toBe(true);
  });
  it("読み込みの行き先が全部解ける（たどれない読み込みは、守りから抜ける）", () => {
    expect(world.graph.unresolved).toEqual([]);
  });
  it("今日のページから言葉の層と札の主張に届く（たどり方が壊れて空になっていない）", () => {
    for (const f of ["shared/words/maxNear.ts", "shared/claims/period.ts", "src/ui/todayAnswer/NearWords.tsx"]) expect(world.scope(f), f).toBe("target");
    expect(world.scope("src/ui/MonthReview.tsx")).toBe("except");
    expect(world.scope("src/reading/ReadingSheet.tsx")).toBe("outside");
  });
});

describe("層の決まり", () => {
  for (const r of RULES)
    it(`${r.status === "draft" ? "【案】" : ""}${r.id}：${r.says}`, () => {
      const found = violationsOf(world, [r.id]);
      if (found.length) throw new Error(`違反 ${found.length} 件\n${found.map((v) => `  ${textLine(v)} … ${SCOPE_NAME[v.scope]}`).join("\n")}`);
    });
});
