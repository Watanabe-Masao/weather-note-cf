// わざと壊す試しを分けて回し、まとめる所（scripts/wpe-breaks-lib.mjs）。定時の実行（.github/workflows/wpe-breaks.yml）が、
// 一部しか回らなかったのに「全部通った」と言わないことを確かめる。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { failedNames, judge, report, shard } from "../../scripts/wpe-breaks-lib.mjs";

const list = ["A", "B", "C", "D", "E"].map((id) => ({ id, kind: `破り方 ${id}`, file: `${id}.ts` }));
const pass = (id: string) => ({ id, ok: true, note: "" });

describe("わざと壊す試しのまとめ", () => {
  it("落ちた試験の名前を、色の印が付いた出力（CI の上）からも読む", () => {
    const esc = "\u001b";
    expect(failedNames("   × TS11 札の言葉 12ms\n ✓ 通った試験")).toEqual(["TS11 札の言葉 12ms"]);
    expect(failedNames(`${esc}[31m   ${esc}[31m×${esc}[31m TS11 札の言葉${esc}[39m${esc}[32m 12${esc}[2mms${esc}[22m${esc}[39m`)).toEqual(["TS11 札の言葉 12ms"]);
  });

  it("分けた組を合わせると、一覧の全部がちょうど 1 回ずつになる", () => {
    const ids = [1, 2, 3, 4].flatMap((i) => shard(list, `${i}/4`).map((b: { id: string }) => b.id));
    expect(ids.sort()).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("組の書き方が違えば止める（黙って 0 件にしない）", () => {
    for (const bad of ["0/4", "5/4", "1", "", undefined]) expect(() => shard(list, bad)).toThrow("--shard");
  });

  it("全部の結果がそろって合格のときだけ、不合格が 0 になる", () => {
    expect(judge(list, list.map((b) => pass(b.id)))).toEqual({ total: 5, failed: [] });
  });

  it("不合格と、結果の無いもの（途中で止まった組）の両方を不合格に数える", () => {
    const r = judge(list, [pass("A"), { id: "B", ok: false, note: "通ってしまった" }, pass("D"), pass("E")]);
    expect(r.failed.map((f: { id: string; note: string }) => [f.id, f.note])).toEqual([
      ["B", "通ってしまった"],
      ["C", "結果が無い（回す途中で止まった）。確かめられなかった"],
    ]);
  });

  it("結果が 1 つも無ければ、全部を不合格に数える", () => {
    expect(judge(list, []).failed).toHaveLength(5);
  });

  it("知らせの文に、件数・id・記録が出て、記録の中の | で表が崩れない", () => {
    const text = report(judge(list, [pass("A"), pass("B"), pass("C"), pass("D"), { id: "E", ok: false, note: "a | b\nc" }]), { sha: "abc1234", url: "https://example.com/1" });
    expect(text).toContain("5 件中 4 件");
    expect(text).toContain("| E | 破り方 E | `E.ts` | a \\| b c |");
  });
});
