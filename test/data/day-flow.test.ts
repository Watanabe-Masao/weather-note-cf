// 流れの状態（shared/claims/dayFlow.ts、12/23 渡辺さん「この状態を適切に管理する必要があります」）。
// docs/day-flow.md（並び 64 通りの表）はこの試験が作る（npm run wpe-map）。手で直さない。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FLOW_LOOKBACK, FLOW_STATES, ZIGZAG_MIN, type FlowDir, type FlowEdge, type FlowState, flowDirOf, flowStateOf, flowSayOf, flowStateOfDirs, flowTrendOf, flowWeightOf } from "../../shared/claims/dayFlow";
import { FLOW_GROUNDS } from "../../shared/claims/grounds";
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
  it("64 通りのどれにも状態がちょうど 1 つ（繰り返すは 5 日分から：3 つの並びには出ない）", () => {
    const seen = new Set<string>();
    for (const p of all64) {
      const s = flowStateOfDirs(p);
      expect(Object.keys(FLOW_STATES)).toContain(s.state);
      seen.add(s.state);
    }
    expect([...seen].sort()).toEqual(Object.keys(FLOW_STATES).filter((k) => k !== "zigzag").sort());
    // 4 つ並べた 256 通りでも、どれも 1 つ。繰り返すはここで初めて出る
    const all256 = all64.flatMap((p) => DIRS.map((d) => [d, ...p]));
    const seen4 = new Set(all256.map((p) => flowStateOfDirs(p).state));
    expect([...seen4].sort()).toEqual(Object.keys(FLOW_STATES).sort());
  });

  it("渡辺さんの 3 つの場合：明日だけ上がる・上がってさらに上がる・上がったり下がったり", () => {
    expect(flowStateOfDirs(["down", "down", "up"])).toEqual({ state: "turn", dir: "up", before: { n: 2, exact: false } });
    expect(flowStateOfDirs(["same", "down", "down", "up"])).toEqual({ state: "turn", dir: "up", before: { n: 2, exact: true } });
    expect(flowStateOfDirs(["down", "up", "up"])).toEqual({ state: "run", dir: "up", n: 2, exact: true });
    expect(flowStateOfDirs(["up", "up", "up"])).toEqual({ state: "run", dir: "up", n: 3, exact: false });
    // 交互が 3 つは「変わる」（外部レビュー 13：9.5→13.2→11.5→16.7℃ は上がっている途中）。4 つ（5 日分）から「繰り返す」
    expect(ZIGZAG_MIN).toBe(4);
    expect(flowStateOfDirs(["up", "down", "up"])).toEqual({ state: "turn", dir: "up", before: { n: 1, exact: true } });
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

  it("つなぎの向き：1℃ 未満はほぼ同じ（連続を切る）、今日ここまでの下限は上がるときだけ、上限は下がるときだけ", () => {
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

  it("小さな動きの向きは捨てない（傾向の材料、12/23 23:17 渡辺さん）：1℃ 未満の上がり・下がり、差 0、1℃ 以上", () => {
    const line = WORD_BOUNDS.nearSame;
    expect(flowWeightOf({ d: 0.4 })).toBe("slightUp");
    expect(flowWeightOf({ d: -(line - 0.1) })).toBe("slightDown");
    expect(flowWeightOf({ d: 0 })).toBe("none");
    expect(flowWeightOf({ d: line })).toBe("clear");
    expect(flowWeightOf({ d: -2 })).toBe("clear");
    expect(flowWeightOf({ d: null })).toBe("unknown");
    expect(flowWeightOf({ d: 2, bound: "atLeast" })).toBe("clear");
    expect(flowWeightOf({ d: 0.4, bound: "atLeast" })).toBe("unknown");
  });

  it("渡辺さんの例：2℃・0.4℃・2℃ と上がると、連続は 0.4℃ で切れて「動き出す」。0.4℃ は小さな上がりとして残る", () => {
    const e = edges([2, 0.4, 2]);
    expect(flowStateOf(e).state).toMatchObject({ state: "start", dir: "up" });
    expect(e.map(flowWeightOf)).toEqual(["clear", "slightUp", "clear"]);
  });

  it("傾向（読み方 A、根拠 research/flow-trend）：同じつなぎを別の読み方で。5 つで 1℃ 以上の逆が無く、合計 2℃ 以上、その向き 3 つ以上、最後もその向き", () => {
    // 小さな上がりが続き、連続は 0.4℃ で切れても、傾向は上がり
    expect(flowTrendOf(edges([0.5, 0.4, -0.3, 0.6, 0.8]))).toEqual({ trend: "up", sum: 2, forecast: false });
    expect(flowStateOf(edges([0.5, 0.4, -0.3, 0.6, 0.8])).state).toMatchObject({ state: "flat" });
    // 連続と傾向を同時に持つ
    const both = edges([1, 1, 0.2, 1, 1]);
    expect(flowStateOf(both).state).toMatchObject({ state: "run", n: 2 });
    expect(flowTrendOf(both)).toMatchObject({ trend: "up" });
    // 1℃ 以上の下がりがあれば言わない・合計が足りない・最後が逆・上がりが 2 つだけ
    expect(flowTrendOf(edges([2, 2, -1, 1, 1]))).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0.3, 0.3, 0.3, 0.3, 0.3]))).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0.8, 0.8, 0.8, 0.8, -0.2]))).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0, 0, 0, 0.9, 0.9]))).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0, 0, 0, 1.2, 1]))).toEqual({ trend: "none" }); // 合計 2.2 でも上がりは 2 つだけ
    expect(flowTrendOf(edges([0, 0.9, 0, 0.9, 0.9]))).toMatchObject({ trend: "up" });
    // 下がりも同じ形
    expect(flowTrendOf(edges([-0.5, -0.4, 0.3, -0.6, -0.8]))).toEqual({ trend: "down", sum: -2, forecast: false });
    // 欠け・短い・下限の差は決めない。予報の日が入れば forecast
    expect(flowTrendOf(edges([0.5, null, 0.4, 0.6, 0.8]))).toEqual({ trend: "unknown" });
    expect(flowTrendOf(edges([1, 1, 1]))).toEqual({ trend: "unknown" });
    const b = edges([0.5, 0.4, 0.3, 0.6, 0.8]);
    b[4] = { ...b[4]!, bound: "atLeast" };
    expect(flowTrendOf(b)).toEqual({ trend: "unknown" });
    expect(flowTrendOf(edges([0.5, 0.4, 0.3, 0.6, 0.8], ["observed", "observed", "observed", "observed", "forecast"]))).toMatchObject({ trend: "up", forecast: true });
  });

  it("予報の日が数えに入るときだけ forecast（言葉の「見込み」）", () => {
    expect(flowStateOf(edges([-2, 2, 2], ["observed", "observed", "forecast"])).forecast).toBe(true);
    expect(flowStateOf(edges([-2, 2, 2])).forecast).toBe(false);
    // 変わる：前の向きの 1 つ（観測）と最後（観測）。それより前の予報（無い）は入らない
    expect(flowStateOf(edges([2, -2, -2, 2], ["forecast", "observed", "observed", "observed"])).forecast).toBe(false);
  });

  it("数の内訳：観測で確かめた分と予報の分を分ける（外部レビュー 9）", () => {
    // 一昨日→昨日 上（観測）・昨日→今日 上（今日ここまで、下限）・今日→明日 上（予報どうし）
    const e = edges([2, 2, 2], ["observed", "soFar", "forecast"]);
    e[1] = { ...e[1]!, bound: "atLeast" };
    const r = flowStateOf(e);
    expect(r.state).toMatchObject({ state: "run", dir: "up", n: 3 });
    expect(r.split).toEqual({ seen: 2, ahead: 1 });
  });

  it("今日→明日は予報どうしで作る：今日ここまでの値で作ると分からないに落ちる（外部レビュー 8、呼ぶ側の決まり）", () => {
    // 昨日 10、今日ここまで 12（下限）、明日の予報 14：今日→明日を今日ここまでから作ると「これ以下」で分からない
    const bad = edges([2, 2], ["soFar", "forecast"]);
    bad[0] = { ...bad[0]!, bound: "atLeast" };
    bad[1] = { ...bad[1]!, bound: "atMost" };
    expect(flowStateOf(bad).state).toEqual({ state: "unknown", at: "last" });
    // 予報どうし（今日の予報 12、明日 14）なら続く
    const good = edges([2, 2], ["soFar", "forecast"]);
    good[0] = { ...good[0]!, bound: "atLeast" };
    expect(flowStateOf(good).state).toMatchObject({ state: "run", n: 2 });
  });

  it("つなぎが続いていなければ断る", () => {
    const e = edges([1, 2]);
    expect(() => flowStateOf([e[0]!, { ...e[1]!, from: "2026-12-20" }])).toThrow(/続いていない/);
  });

  it("札の文の材料（12/23 23:12 渡辺さん）：観測の続き＋明日の向き、2 つの関係（同じ・逆・ほぼ同じ）は状態の側で決める", () => {
    const F: FlowEdge["basis"][] = ["observed", "observed", "observed", "forecast"];
    // 上がり 3 回（観測）＝4 日間、明日も上がる
    const up = flowSayOf(edges([1.5, 2, 1.2, 3], F));
    expect(up.seen).toEqual({ dir: "up", rises: 3, days: 4, exact: false, to: "2026-12-13" });
    expect(up.ahead).toEqual({ dir: "up", to: "2026-12-14" });
    expect(up.relation).toBe("same");
    expect(flowSayOf(edges([1.5, 2, 1.2, -2], F)).relation).toBe("opposite");
    expect(flowSayOf(edges([1.5, 2, 1.2, 0.4], F)).relation).toBe("flat");
    // 予報が分からなければ関係は無い（観測の続きは言える）
    const noAhead = flowSayOf(edges([1.5, 2, 1.2, null], F));
    expect(noAhead.seen?.days).toBe(4);
    expect(noAhead.relation).toBeNull();
    // 予報の無い並び：観測だけ
    expect(flowSayOf(edges([-1.5, -2])).seen).toMatchObject({ dir: "down", rises: 2, days: 3 });
    expect(flowSayOf(edges([-1.5, -2])).ahead).toBeNull();
  });
  it("札の文の材料：観測の続きは 2 つ以上・観測だけで数える。予報が途中にあれば作らない", () => {
    const F: FlowEdge["basis"][] = ["observed", "observed", "forecast"];
    expect(flowSayOf(edges([0.3, 2, 3], F)).seen).toBeNull(); // 観測の上がり 1 回は続きでない（動き出す）
    expect(flowSayOf(edges([0.3, 2, 3], F)).relation).toBeNull();
    expect(flowSayOf(edges([2, 2, 2], ["observed", "forecast", "observed"])).seen).toBeNull();
    // 前が 1℃ 以上の下がりなら exact
    expect(flowSayOf(edges([-2, 1.5, 2, 3], ["observed", "observed", "observed", "forecast"])).seen).toMatchObject({ rises: 2, days: 3, exact: true });
  });
  it("根拠の確かさは台帳（shared/claims/grounds.ts）が決め、状態は名前と場所を渡すだけ（いまは連続・傾向とも仮置き）", () => {
    const s = flowSayOf(edges([1.5, 2]));
    expect(s.grounds).toBe(FLOW_GROUNDS.run.grounds);
    expect(s.groundsRef).toBe("research/one-degree/README.md");
    for (const g of Object.values(FLOW_GROUNDS)) expect(readFileSync(g.ref, "utf8").length).toBeGreaterThan(0);
  });
  it("docs/day-flow.md が表と同じ", () => {
    const rows = all64.map((p) => `| ${p.map((d) => MARK[d]).join(" | ")} | ${said(flowStateOfDirs(p))} |`);
    const now = [
      "# 流れの状態の表",
      "",
      "試験（`test/data/day-flow.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。決まりの本体は `shared/claims/dayFlow.ts` の頭。",
      "",
      "隣り合う日のつなぎの向き 3 つ（古い順。最後が札の主文のつなぎ）の並び 64 通りと、その状態。数はさかのぼって数えたつなぎの数で、この表は 3 つだけを渡したときの値（「以上」＝もっと前を渡せば伸びるかもしれない）。「繰り返す」は交互が " + ZIGZAG_MIN + " つ（5 日分）からなので、3 つの並びには出ない（試験は 4 つの並び 256 通りでも 1 つずつを確かめる）。",
      `「ほぼ同じ」は差が ${WORD_BOUNDS.nearSame}℃ 未満（WORD_BOUNDS.nearSame）で、連続を切る。小さな動きの向きは flowWeightOf が別に返す（傾向の材料）。さかのぼるのは ${FLOW_LOOKBACK} つまで。`,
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
