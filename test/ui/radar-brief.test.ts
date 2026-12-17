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
  // 12/17（段3 中の①）：今後の雨は 5 分ごとの予報の終わり（60 分＝あす 0:15）から先だけ。105 分のこま（45〜105 分）は 5 分ごとの予報と
  // 時間が重なるので使わず、言えるのはあす 0:15 まで（前は「あす 1:00まで雨なし」：2 つの予報で同じ時間を言っていた）。
  it("今後の雨の一覧が途中まで（105 分＝あす 1:00 まで）でも、5 分ごとの予報と重なるこまは使わず、あす 0:15 までの雨なし（B08）", () => {
    const short = hours.slice(0, 2);
    const m = new Map<string, Level>([...frames.map((x) => [frameKey(x), -1] as const), ...short.map((x) => [frameKey(x), -1] as const)]);
    expect(radarBrief(NOW, frames, short, m, NOW_MS)).toBe("あす 0:15まで雨なし");
  });
  it("23時台に 0:00 ごろから雨なら「あす 0:00ごろ雨」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 45: 0, 50: 0 }), NOW_MS)).toBe("あす 0:00ごろ雨");
  });
  it("いま降っていれば「いま雨」、今後の雨だけなら「H時台に雨」（1時間の始まり、日をまたげば「あす」）", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 0: 1 }), NOW_MS)).toBe("いま雨");
    expect(radarBrief(NOW, frames, hours, all(-1, {}, { 165: 0 }), NOW_MS)).toBe("あす 1時台に雨");
  });
  // 12/16 外部の点検 B08：雨なしは、予測のある所まで（届いたこまの終わり、23:15 から 225 分＝あす 3:00）と言う。その先を雨なしとしない。
  it("どのこまも雨なしなら「◯時まで雨なし」、一部が読めなければそう添える、全部読めなければ「取れず」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1), NOW_MS)).toBe("あす 3:00まで雨なし");
    expect(radarBrief(NOW, frames, hours, all(-1, { 30: "missing" }), NOW_MS)).toBe("あす 3:00まで雨なし（一部取れず）");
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
