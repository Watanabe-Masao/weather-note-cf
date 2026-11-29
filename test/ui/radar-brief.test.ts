// #551（11/29）：まとめの雨の行の横のチップ「雨雲レーダー：…」の言葉。行（1 時間ごとの予報）と出どころを分け、
// レーダーの言葉はチップだけで言う。読めていない・取れなかったを「雨なし」と言わない。
import { describe, expect, it } from "vitest";
import { frameKey, type Level, radarBrief } from "../../src/ui/rainNow/rainNowData";
import type { RainFrame } from "../../shared/rainNow";

// 「今」＝ 2026-11-27 23:15 JST（14:15 UTC）
const NOW = "20261127141500";
const NOW_MS = Date.UTC(2026, 10, 27, 14, 20);
const f = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: NOW, member: "none", validtime: `${m}` });
const frames = [f(-10, "obs"), f(0, "obs"), ...[5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((m) => f(m, "nowcast"))];
const hours = [f(-60, "hourly"), ...[105, 165, 225].map((m) => f(m, "hourly"))];
const all = (l: Level, over: Record<number, Level> = {}, hourOver: Record<number, Level> = {}) =>
  new Map<string, Level>([...frames.map((x) => [frameKey(x), over[x.m] ?? l] as const), ...hours.map((x) => [frameKey(x), hourOver[x.m] ?? l] as const)]);

describe("雨雲レーダーのチップの言葉", () => {
  it("23時台に 0:00 ごろから雨なら「あす 0:00ごろ雨」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 45: 0, 50: 0 }), NOW_MS)).toBe("あす 0:00ごろ雨");
  });
  it("いま降っていれば「いま雨」、今後の雨だけなら「H時台に雨」（1時間の始まり、日をまたげば「あす」）", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 0: 1 }), NOW_MS)).toBe("いま雨");
    expect(radarBrief(NOW, frames, hours, all(-1, {}, { 165: 0 }), NOW_MS)).toBe("あす 1時台に雨");
  });
  it("どのこまも雨なしなら「雨なし」、一部が読めなければそう添える、全部読めなければ「取れず」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1), NOW_MS)).toBe("雨なし");
    expect(radarBrief(NOW, frames, hours, all(-1, { 30: "missing" }), NOW_MS)).toBe("雨なし（一部取れず）");
    expect(radarBrief(NOW, frames, hours, all("missing"), NOW_MS)).toBe("取れず");
  });
  it("段を読んでいる途中は「読み込み中」（雨なしと言わない）、実況が無い・古いときもそう言う", () => {
    const part = all(-1);
    part.delete(frameKey(frames[5]));
    expect(radarBrief(NOW, frames, hours, part, NOW_MS)).toBe("読み込み中");
    expect(radarBrief(null, frames, hours, all(-1), NOW_MS)).toBe("取れず");
    expect(radarBrief(NOW, frames, hours, all(-1), NOW_MS + 2 * 3_600_000)).toBe("一覧が古い");
  });
});
