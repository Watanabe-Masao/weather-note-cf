// 流れの状態（shared/claims/dayFlow.ts、12/23 渡辺さん「この状態を適切に管理する必要があります」）。
// docs/day-flow.md（並び 64 通りの表）はこの試験が作る（npm run wpe-map）。手で直さない。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FLOW_LOOKBACK, FLOW_STATES, ZIGZAG_MIN, type FlowDir, type FlowEdge, type FlowState, flowDirOf, flowStateOf, type FlowSayInput, TODAY_SETTLED_HOUR, TREND_MOVES, TREND_SPAN, TREND_SUM, flowSayOf, flowStateOfDirs, flowTrendOf, flowWeightOf } from "../../shared/claims/dayFlow";
import { GROUNDS } from "../../shared/claims/grounds";
import type { TodayMaxHeld } from "../../shared/claims/todayMaxHeld";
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

// 札の文の材料の並び：基準日 B、past は一昨日→昨日で終わる観測の差、soFar は [差, 下限か]、todayFc・tomorrowFc は予報の差（null＝読めない）。
const B = "2026-12-14";
type Mk = { past: number[]; soFar?: [number, "atLeast"?]; todayFc?: number | null; tomorrowFc?: number | null };
const day = (base: string, n: number) => new Date(Date.parse(base + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const inp = (m: Mk, base = B, held: TodayMaxHeld = "held"): FlowSayInput => ({
  item: "max",
  baseDate: base,
  past: m.past.map((d, k) => ({ from: day(B, k - m.past.length - 1), to: day(B, k - m.past.length), d, basis: "observed" })),
  ...(m.soFar ? { soFar: { from: day(B, -1), to: B, d: m.soFar[0], basis: "soFar" as const, ...(m.soFar[1] ? { bound: m.soFar[1] } : {}) } } : {}),
  ...(m.todayFc !== undefined ? { todayFc: { from: day(B, -1), to: B, d: m.todayFc, basis: "forecast" as const } } : {}),
  ...(m.tomorrowFc !== undefined ? { tomorrowFc: { from: B, to: day(B, 1), d: m.tomorrowFc, basis: "forecast" as const } } : {}),
  todayHeld: held,
});
const say = (m: Mk, base = B, held: TodayMaxHeld = "held") => flowSayOf(inp(m, base, held));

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
    const line = WORD_BOUNDS.nearSame.run;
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
    const line = WORD_BOUNDS.nearSame.run;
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
    expect(flowTrendOf(edges([0.5, 0.4, -0.3, 0.6, 0.8]), "max")).toMatchObject({ trend: "up", sum: 2, forecast: false });
    expect(flowStateOf(edges([0.5, 0.4, -0.3, 0.6, 0.8])).state).toMatchObject({ state: "flat" });
    // 連続と傾向を同時に持つ
    const both = edges([1, 1, 0.2, 1, 1]);
    expect(flowStateOf(both).state).toMatchObject({ state: "run", n: 2 });
    expect(flowTrendOf(both, "max")).toMatchObject({ trend: "up" });
    // 1℃ 以上の下がりがあれば言わない・合計が足りない・最後が逆・上がりが 2 つだけ
    expect(flowTrendOf(edges([2, 2, -1, 1, 1]), "max")).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0.3, 0.3, 0.3, 0.3, 0.3]), "max")).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0.8, 0.8, 0.8, 0.8, -0.2]), "max")).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0, 0, 0, 0.9, 0.9]), "max")).toEqual({ trend: "none" });
    expect(flowTrendOf(edges([0, 0, 0, 1.2, 1]), "max")).toEqual({ trend: "none" }); // 合計 2.2 でも上がりは 2 つだけ
    expect(flowTrendOf(edges([0, 0.9, 0, 0.9, 0.9]), "max")).toMatchObject({ trend: "up" });
    // 下がりも同じ形
    expect(flowTrendOf(edges([-0.5, -0.4, 0.3, -0.6, -0.8]), "max")).toMatchObject({ trend: "down", sum: -2, forecast: false });
    // 欠け・短い・下限の差は決めない。予報の日が入れば forecast
    expect(flowTrendOf(edges([0.5, null, 0.4, 0.6, 0.8]), "max")).toMatchObject({ trend: "unknown" });
    expect(flowTrendOf(edges([1, 1, 1]), "max")).toMatchObject({ trend: "unknown" });
    const b = edges([0.5, 0.4, 0.3, 0.6, 0.8]);
    b[4] = { ...b[4]!, bound: "atLeast" };
    expect(flowTrendOf(b, "max")).toMatchObject({ trend: "unknown" });
    expect(flowTrendOf(edges([0.5, 0.4, 0.3, 0.6, 0.8], ["observed", "observed", "observed", "observed", "forecast"]), "max")).toMatchObject({ trend: "up", forecast: true });
    // 外部レビュー 1 必須 3：日が抜けた並び・全部が予報の並びは決めない。答えに台帳の確かさ（向き・要素ごと）
    const gap = edges([0.5, 0.4, 0.3, 0.6, 0.8]);
    gap[3] = { ...gap[3]!, from: "2026-12-01" };
    expect(flowTrendOf(gap, "max")).toMatchObject({ trend: "unknown", why: "日が続いていない" });
    expect(flowTrendOf(edges([0.5, 0.4, 0.3, 0.6, 0.8], Array(5).fill("forecast")), "max")).toMatchObject({ trend: "unknown", why: "全部が予報" });
    expect(flowTrendOf(edges([-0.5, -0.4, 0.3, -0.6, -0.8]), "max")).toMatchObject({ groundsId: "flow.trend.max.down", grounds: "provisional" });
    expect(flowTrendOf(edges([0.5, 0.4, -0.3, 0.6, 0.8]), "min")).toMatchObject({ groundsId: "flow.trend.min.up" });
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

  it("札の文の材料（12/23 23:12 渡辺さん）：観測の続き＋予報の部品、2 つの関係（同じ・逆・ほぼ同じ）は状態の側で決める", () => {
    // 今日ここまでが続きと同じ向きに 1℃ 以上：今日まで数え、予報の部品は明日
    const up = say({ past: [-2, 1.5, 2], soFar: [1.2, "atLeast"], tomorrowFc: 3 });
    expect(up.status).toBe("ok");
    expect(up.seen).toEqual({ dir: "up", rises: 3, days: 4, exact: true, to: B, through: "today", provisional: false });
    expect(up.ahead).toEqual({ day: "tomorrow", status: "ok", dir: "up", to: "2026-12-15", provisional: false });
    expect(up.relation).toBe("same");
    expect(say({ past: [-2, 1.5, 2], soFar: [1.2, "atLeast"], tomorrowFc: -2 }).relation).toBe("opposite");
    expect(say({ past: [-2, 1.5, 2], soFar: [1.2, "atLeast"], tomorrowFc: 0.4 }).relation).toBe("flat");
    // 朝（今日ここまでがまだ昨日に届かない）：昨日まで数え、予報の部品は今日（12/24 0:09 渡辺さん「昨日までで切る」）
    const am = say({ past: [-2, 1.5, 2], soFar: [-3, "atLeast"], todayFc: 2, tomorrowFc: 3 });
    expect(am.seen).toMatchObject({ rises: 2, days: 3, through: "yesterday", to: "2026-12-13" });
    expect(am.ahead).toMatchObject({ day: "today", status: "ok", dir: "up" });
    // 下がりは今日を確かめられないので、いつも昨日まで＋今日の見込み
    const dn = say({ past: [2, -1.5, -2], soFar: [-3, "atLeast"], todayFc: -2, tomorrowFc: -3 });
    expect(dn.seen).toMatchObject({ dir: "down", through: "yesterday" });
    expect(dn.relation).toBe("same");
    // 予報が無い（null）と、あるが読めない（unknown）を分ける
    expect(say({ past: [-2, 1.5, 2] }).ahead).toBeNull();
    expect(say({ past: [-2, 1.5, 2], todayFc: null }).ahead).toMatchObject({ day: "today", status: "unknown" });
  });
  it("入口で並びを確かめる（外部レビュー 1 必須 4）：日・知り方が合わなければ断る、予報を越えた日は予報の部品を言わない", () => {
    expect(say({ past: [-2, 1.5, 2] }, "2026-12-15").status).toBe("refused"); // 観測の最後が昨日でない（基準日がずれた・先週の並び）
    const late = flowSayOf({ ...inp({ past: [-2, 1.5, 2] }), todayFc: { from: B, to: "2026-12-15", d: 2, basis: "forecast" } });
    expect(late).toMatchObject({ status: "refused" }); // 「今日の予報」のつもりで明日のつなぎ
    const asObs = flowSayOf({ ...inp({ past: [-2, 1.5, 2] }), tomorrowFc: { from: B, to: "2026-12-15", d: 2, basis: "observed" } });
    expect(asObs.status).toBe("refused"); // 明日を観測と渡す
    const mixed = inp({ past: [-2, 1.5, 2] });
    expect(flowSayOf({ ...mixed, past: mixed.past.map((e, k) => (k === 1 ? { ...e, basis: "forecast" as const } : e)) }).status).toBe("refused");
    // 昨日 12℃・今日ここまで 15℃（+3）・今日の予報 12℃・明日 14℃：観測が予報を越えた日は、明日の部品を言わない（前回の必須 4 と同じ守り）
    const ex = say({ past: [-2, 1.5, 2], soFar: [3, "atLeast"], todayFc: 0, tomorrowFc: 2 }, B, "exceeded");
    expect(ex.seen).toMatchObject({ through: "today", days: 4 });
    expect(ex.ahead).toMatchObject({ day: "tomorrow", status: "unknown" });
    expect(ex.relation).toBeNull();
    expect(say({ past: [-2, 1.5, 2], todayFc: 2 }, B, "unknown").relation).toBeNull();
  });
  it("答えは基準日・値の質を持つ（必須 7）。速報を含む続きは provisional", () => {
    const i = inp({ past: [-2, 1.5, 2], todayFc: 2 });
    const s = flowSayOf({ ...i, past: i.past.map((e, k) => (k === 2 ? { ...e, toProvisional: true as const } : e)) });
    expect(s.baseDate).toBe(B);
    expect(s.seen?.provisional).toBe(true);
    expect(flowSayOf(i).seen?.provisional).toBe(false);
  });
  it("根拠の台帳（shared/claims/grounds.ts）：確かさは観測の部品と予報の部品で別。状態は台帳の番号を指すだけ", () => {
    const s = say({ past: [-2, 1.5, 2], todayFc: 2 });
    expect(s.groundsIds).toEqual({ seen: "flow.run.line", ahead: "flow.ahead.line" });
    expect(s.grounds).toEqual({ seen: GROUNDS["flow.run.line"].grounds, ahead: GROUNDS["flow.ahead.line"].grounds });
    expect(JSON.stringify(s)).not.toMatch(/research\//);
  });
  it("台帳の値・版・確かさは 1 つの組（勧め 3）：値か確かさだけを変えて版を上げなければ落ちる", () => {
    // 版ごとに、使う値と確かさを固定して書く。値を変えたら版を上げ、ここに 1 行足す
    const FROZEN: Record<string, Record<number, string>> = {
      "flow.run.line": { 1: '{"nearSame":1}|provisional' },
      "flow.ahead.line": { 1: '{"nearSame":1}|provisional' },
      "flow.today.settled": { 1: '{"hour":18}|provisional' },
      "flow.trend.max.up": { 1: '{"span":5,"sum":2,"moves":3}|provisional' },
      "flow.trend.max.down": { 1: '{"span":5,"sum":2,"moves":3}|provisional' },
      "flow.trend.min.up": { 1: '{"span":5,"sum":2,"moves":3}|provisional' },
      "flow.trend.min.down": { 1: '{"span":5,"sum":2,"moves":3}|provisional' },
      "day.sun.little": { 1: '{"hours":1}|provisional' },
      "move.clue.models": { 1: '{"gap":1,"biasDays":60,"biasMin":40}|provisional' },
      "move.clue.issue": { 1: '{"step":2}|provisional' },
      "move.clue.rain": { 1: '{"pop":50}|provisional' },
    };
    for (const [id, g] of Object.entries(GROUNDS)) {
      expect(FROZEN[id]?.[g.version], id).toBe(`${JSON.stringify(g.value)}|${g.grounds}`);
      expect(g.ref.length).toBeGreaterThan(0);
    }
    // 台帳の値は部品の定数と同じ
    expect(GROUNDS["flow.run.line"].value.nearSame).toBe(WORD_BOUNDS.nearSame.run);
    expect(GROUNDS["flow.ahead.line"].value.nearSame).toBe(WORD_BOUNDS.nearSame.run);
    expect(GROUNDS["day.sun.little"].value.hours).toBe(WORD_BOUNDS.sunLittle);
    expect(GROUNDS["flow.today.settled"].value.hour).toBe(TODAY_SETTLED_HOUR);
    for (const id of ["flow.trend.max.up", "flow.trend.max.down", "flow.trend.min.up", "flow.trend.min.down"] as const)
      expect(GROUNDS[id].value).toEqual({ span: TREND_SPAN, sum: TREND_SUM, moves: TREND_MOVES });
    expect(readFileSync("research/one-degree/README.md", "utf8").length).toBeGreaterThan(0);
  });
  it("docs/day-flow.md が表と同じ", () => {
    const rows = all64.map((p) => `| ${p.map((d) => MARK[d]).join(" | ")} | ${said(flowStateOfDirs(p))} |`);
    const now = [
      "# 流れの状態の表",
      "",
      "試験（`test/data/day-flow.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。決まりの本体は `shared/claims/dayFlow.ts` の頭。",
      "",
      "隣り合う日のつなぎの向き 3 つ（古い順。最後が札の主文のつなぎ）の並び 64 通りと、その状態。数はさかのぼって数えたつなぎの数で、この表は 3 つだけを渡したときの値（「以上」＝もっと前を渡せば伸びるかもしれない）。「繰り返す」は交互が " + ZIGZAG_MIN + " つ（5 日分）からなので、3 つの並びには出ない（試験は 4 つの並び 256 通りでも 1 つずつを確かめる）。",
      `「ほぼ同じ」は差が ${WORD_BOUNDS.nearSame.run}℃ 未満（WORD_BOUNDS.nearSame.run、続きを切る線）で、連続を切る。小さな動きの向きは flowWeightOf が別に返す（傾向の材料）。さかのぼるのは ${FLOW_LOOKBACK} つまで。`,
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
