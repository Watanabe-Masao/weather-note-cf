// 流れの状態（shared/claims/dayFlow.ts、12/23 渡辺さん「この状態を適切に管理する必要があります」）。
// docs/day-flow.md（並び 64 通りの表）はこの試験が作る（npm run wpe-map）。手で直さない。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FLOW_LOOKBACK, FLOW_STATES, type FlowDir, type FlowEdge, type FlowState, flowDirOf, flowStateOf, flowStateOfDirs } from "../../shared/claims/dayFlow";
import { WORD_BOUNDS } from "../../shared/wpe/ledger";

const DOC = "docs/day-flow.md";
const WRITE = !!process.env.WPE_MAP_WRITE;
const DIRS: FlowDir[] = ["up", "down", "same", "unknown"];
const MARK: Record<FlowDir, string> = { up: "上", down: "下", same: "ほぼ同じ", unknown: "分からない" };

const all64 = DIRS.flatMap((a) => DIRS.flatMap((b) => DIRS.map((c) => [a, b, c] as FlowDir[])));
const said = (s: FlowState): string => {
  const w = (d: "up" | "down") => (d === "up" ? "上" : "下");
  const k = (n: number, exact: boolean) => `${n}${exact ? "" : " 以上"}`;
  switch (s.state) {
    case "unknown":
      return `分からない（${s.at === "last" ? "最後" : s.at === "prev" ? "1 つ前" : "つなぎ無し"}）`;
    case "flat":
      return `横ばい（${k(s.n, s.exact)}）`;
    case "start":
      return `動き出す（${w(s.dir)}）`;
    case "run":
      return `続く（${w(s.dir)}、${k(s.n, s.exact)}）`;
    case "zigzag":
      return `繰り返す（${w(s.dir)}、${k(s.n, s.exact)}）`;
    case "turn":
      return `変わる（${w(s.dir)}へ、前の向き ${k(s.before.n, s.before.exact)}）`;
  }
};

const edges = (ds: (number | null)[], basis: FlowEdge["basis"][] = []): FlowEdge[] =>
  ds.map((d, i) => ({ from: `2026-12-${String(10 + i).padStart(2, "0")}`, to: `2026-12-${String(11 + i).padStart(2, "0")}`, d, basis: basis[i] ?? "observed" }));

describe("流れの状態", () => {
  it("64 通りのどれにも状態がちょうど 1 つ（6 つの状態がどれも出る）", () => {
    const seen = new Set<string>();
    for (const p of all64) {
      const s = flowStateOfDirs(p);
      expect(Object.keys(FLOW_STATES)).toContain(s.state);
      seen.add(s.state);
    }
    expect([...seen].sort()).toEqual(Object.keys(FLOW_STATES).sort());
  });

  it("渡辺さんの 3 つの場合：明日だけ上がる・上がってさらに上がる・上がったり下がったり", () => {
    expect(flowStateOfDirs(["down", "down", "up"])).toEqual({ state: "turn", dir: "up", before: { n: 2, exact: false } });
    expect(flowStateOfDirs(["same", "down", "down", "up"])).toEqual({ state: "turn", dir: "up", before: { n: 2, exact: true } });
    expect(flowStateOfDirs(["down", "up", "up"])).toEqual({ state: "run", dir: "up", n: 2, exact: true });
    expect(flowStateOfDirs(["up", "up", "up"])).toEqual({ state: "run", dir: "up", n: 3, exact: false });
    expect(flowStateOfDirs(["up", "down", "up"])).toEqual({ state: "zigzag", dir: "up", n: 3, exact: false });
    expect(flowStateOfDirs(["same", "down", "up", "down", "up"])).toEqual({ state: "zigzag", dir: "up", n: 4, exact: true });
  });

  it("日が進むと計算し直す：続く（2）の翌日、明日も上がれば続く（3）、下がれば変わる", () => {
    const today = ["down", "up", "up"] as FlowDir[];
    expect(flowStateOfDirs(today)).toMatchObject({ state: "run", n: 2 });
    expect(flowStateOfDirs([...today, "up"])).toMatchObject({ state: "run", n: 3, exact: true });
    expect(flowStateOfDirs([...today, "down"])).toEqual({ state: "turn", dir: "down", before: { n: 2, exact: true } });
  });

  it("さかのぼるのは 7 つまで：それより長い続きは 7 以上", () => {
    const long = Array<FlowDir>(10).fill("up");
    expect(FLOW_LOOKBACK).toBe(7);
    expect(flowStateOfDirs(long)).toEqual({ state: "run", dir: "up", n: 7, exact: false });
    expect(flowStateOfDirs(["down", ...Array<FlowDir>(6).fill("up")])).toEqual({ state: "run", dir: "up", n: 6, exact: true });
  });

  it("分からないつなぎで数えを止め、下限にする（続いていないとは言わない）", () => {
    expect(flowStateOfDirs(["up", "unknown", "up", "up"])).toEqual({ state: "run", dir: "up", n: 2, exact: false });
    expect(flowStateOfDirs(["unknown", "up"])).toEqual({ state: "unknown", at: "prev" });
    expect(flowStateOfDirs(["up", "unknown"])).toEqual({ state: "unknown", at: "last" });
    expect(flowStateOfDirs([])).toEqual({ state: "unknown", at: "none" });
  });

  it("つなぎの向き：1℃ 未満はほぼ同じ、今日ここまでの下限は上がるときだけ、上限は下がるときだけ", () => {
    const line = WORD_BOUNDS.nearSame;
    expect(flowDirOf({ d: line - 0.1 })).toBe("same");
    expect(flowDirOf({ d: -(line - 0.1) })).toBe("same");
    expect(flowDirOf({ d: line })).toBe("up");
    expect(flowDirOf({ d: -line })).toBe("down");
    expect(flowDirOf({ d: line, bound: "atLeast" })).toBe("up");
    expect(flowDirOf({ d: -3, bound: "atLeast" })).toBe("unknown");
    expect(flowDirOf({ d: 0, bound: "atLeast" })).toBe("unknown");
    expect(flowDirOf({ d: -line, bound: "atMost" })).toBe("down");
    expect(flowDirOf({ d: 3, bound: "atMost" })).toBe("unknown");
    expect(flowDirOf({ d: null })).toBe("unknown");
  });

  it("予報の日が数えに入るときだけ forecast（言葉の「見込み」）", () => {
    expect(flowStateOf(edges([-2, 2, 2], ["observed", "observed", "forecast"])).forecast).toBe(true);
    expect(flowStateOf(edges([-2, 2, 2])).forecast).toBe(false);
    // 変わる：前の向きの 1 つ（観測）と最後（観測）。それより前の予報（無い）は入らない
    expect(flowStateOf(edges([2, -2, -2, 2], ["forecast", "observed", "observed", "observed"])).forecast).toBe(false);
  });

  it("つなぎが続いていなければ断る", () => {
    const e = edges([1, 2]);
    expect(() => flowStateOf([e[0]!, { ...e[1]!, from: "2026-12-20" }])).toThrow(/続いていない/);
  });

  it("docs/day-flow.md が表と同じ", () => {
    const rows = all64.map((p) => `| ${p.map((d) => MARK[d]).join(" | ")} | ${said(flowStateOfDirs(p))} |`);
    const now = [
      "# 流れの状態の表",
      "",
      "試験（`test/data/day-flow.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。決まりの本体は `shared/claims/dayFlow.ts` の頭。",
      "",
      "隣り合う日のつなぎの向き 3 つ（古い順。最後が札の主文のつなぎ）の並び 64 通りと、その状態。数はさかのぼって数えたつなぎの数で、この表は 3 つだけを渡したときの値（「以上」＝もっと前を渡せば伸びるかもしれない）。",
      `「ほぼ同じ」は差が ${WORD_BOUNDS.nearSame}℃ 未満（WORD_BOUNDS.nearSame）。さかのぼるのは ${FLOW_LOOKBACK} つまで。`,
      "",
      `状態は 6 つ：${Object.values(FLOW_STATES).join("・")}。`,
      "",
      "| 2 つ前 | 1 つ前 | 最後 | 状態 |",
      "|---|---|---|---|",
      ...rows,
      "",
    ].join("\n");
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
