// #551（11/29）：まとめの雨の行の横のチップ「雨雲レーダー：…」の言葉。行（1 時間ごとの予報）と出どころを分け、
// レーダーの言葉はチップだけで言う。読めていない・取れなかったを「雨なし」と言わない。
import { describe, expect, it } from "vitest";
import { frameKey, type Level, type RainFrame } from "../../shared/rainNow";
import { radarBrief } from "../support/rainText";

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
  // 時間が重なるので、雨の言葉には使わない。12/18（雨のレビューの PR-A、渡辺さん）：そのこまが雨なしなら、5 分ごとの予報の終わりから
  // その終わりまでの雨なしの根拠にはなるので、雨なしの終わりはあす 1:00（どちらも雨なしで、逆のことは言わない）。
  it("今後の雨の一覧が途中まで（105 分＝あす 1:00 まで）なら、5 分ごとの予報の終わりをまたぐ雨なしのこまで埋めて、あす 1:00 までの雨なし（B08）", () => {
    const short = hours.slice(0, 2);
    const m = new Map<string, Level>([...frames.map((x) => [frameKey(x), -1] as const), ...short.map((x) => [frameKey(x), -1] as const)]);
    expect(radarBrief(NOW, frames, short, m, NOW_MS)).toBe("雨なし（予測は あす 1:00 まで）");
  });
  // 12/18 雨のレビュー RN-02：雨なしは今から穴なく続けて読めた所まで。答えは 23:15 から手で数えた。
  it("RN-02：またぐこまが雨なら埋めず、5 分ごとの予報の終わり（あす 0:15）まで。その雨は今後の雨の言葉に使わない（D27）", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, {}, { 105: 0 }), NOW_MS)).toBe("雨なし（あす 0:15 まで。その先は分からない）");
  });
  it("RN-02：1 時間のこまの間に穴があれば、穴の手前（あす 2:00）まで。その先が雨なしでも、穴をまたいで「まで雨なし」と言わない", () => {
    const h = [f(-60, "hourly"), ...[105, 165, 300].map((m) => f(m, "hourly"))];
    const m = new Map<string, Level>([...frames.map((x) => [frameKey(x), -1] as const), ...h.map((x) => [frameKey(x), -1] as const)]);
    expect(radarBrief(NOW, frames, h, m, NOW_MS)).toBe("雨なし（あす 2:00 まで。その先は一部予報なし）");
  });
  it("RN-02：5 分ごとの予報が途中で無い（一覧の穴）なら、その手前（23:35）まで", () => {
    const fr = frames.filter((x) => x.m !== 25);
    const m = new Map<string, Level>([...fr.map((x) => [frameKey(x), -1] as const), ...hours.map((x) => [frameKey(x), -1] as const)]);
    expect(radarBrief(NOW, fr, hours, m, NOW_MS)).toBe("雨なし（23:35 まで。その先は一部予報なし）");
  });
  it("RN-06：「あす」は見ている時計の日で決める（23:55 の一覧を 0:05 に見たら、0:10 の雨は「あす」でない）", () => {
    const now = "20261127145500";
    expect(radarBrief(now, frames, hours, all(-1, { 15: 0 }), Date.UTC(2026, 10, 27, 15, 5))).toBe("0:10ごろ雨の見込み");
  });
  it("RN-06：1 時間のこまの始まりが正時でなければ「◯時台」と言わず、その 1 時間を言う（1:05〜2:05 を「1時台」と言わない）", () => {
    const h = [f(110, "hourly"), f(170, "hourly")];
    const m = new Map<string, Level>([...frames.map((x) => [frameKey(x), -1] as const), [frameKey(h[0]), -1] as const, [frameKey(h[1]), 0] as const]);
    expect(radarBrief(NOW, frames, h, m, NOW_MS)).toBe("あす 1:05〜2:05に雨の見込み");
  });
  it("23時台に 0:00 ごろから雨なら「あす 0:00ごろ雨」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 45: 0, 50: 0 }), NOW_MS)).toBe("あす 0:00ごろ雨の見込み");
  });
  it("いま降っていれば「いま雨」、今後の雨だけなら「H時台に雨」（1時間の始まり、日をまたげば「あす」）", () => {
    expect(radarBrief(NOW, frames, hours, all(-1, { 0: 1 }), NOW_MS)).toBe("いま雨");
    expect(radarBrief(NOW, frames, hours, all(-1, {}, { 165: 0 }), NOW_MS)).toBe("あす 1時台に雨の見込み");
  });
  // 12/16 外部の点検 B08：雨なしは、予測のある所まで（届いたこまの終わり、23:15 から 225 分＝あす 3:00）と言う。その先を雨なしとしない。
  it("どのこまも雨なしなら「◯時まで雨なし」、一部が読めなければそう添える、全部読めなければ「取れず」", () => {
    expect(radarBrief(NOW, frames, hours, all(-1), NOW_MS)).toBe("雨なし（予測は あす 3:00 まで）");
    // 読めないこま（23:45）の先は、その先が雨なしでも「まで雨なし」に入れない（12/18 雨のレビュー RN-02。前は「あす 3:00まで雨なし（一部取れず）」）
    expect(radarBrief(NOW, frames, hours, all(-1, { 30: "missing" }), NOW_MS)).toBe("雨なし（23:40 まで。一部取れず）");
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
