// 雨の見込みのグラフの下の段（1時間の降水量）：途中の値の無い時間を、雨なし（空白）と同じに見せない（12/25 渡辺さんの実機）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { frameKey, type Level, type RainFrame } from "../../shared/rainNow";
import { RainNowGraph } from "../../src/ui/rainNow/RainNowGraph";

const now = "20261224225500";
const frame = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: now, validtime: `m${m}`, member: "none" });
const draw = (ends: number[]) => {
  const frames = [frame(0, "obs")];
  const hours = ends.map((m) => frame(m, "hourly"));
  const levels = new Map<string, Level>([...frames, ...hours].map((f) => [frameKey(f), -1]));
  return renderToStaticMarkup(createElement(RainNowGraph, { now, m: 0, span: "6", onPick: () => {}, frames, hours, levels }));
};
const lines = (s: string) => s.split('class="rn-gap"').length - 1;

describe("1時間の降水量の、途中の値の無い時間", () => {
  it("続いていれば印は無い（全部が雨なしでも）", () => expect(lines(draw([-120, -60, 0, 60, 120, 180]))).toBe(0));
  it("間が空けば、その間だけ底の線を点線にする", () => {
    const s = draw([-85, -15, 45, 105, 165]);
    expect(lines(s)).toBe(1);
    expect(s).toContain('data-gap="-85"');
  });
  it("広い所には「データなし」とも書き、狭い所には書かない", () => {
    const words = (s: string) => s.slice(s.indexOf('data-gap="')).split("データなし").length - 1;
    expect(words(draw([-120, 60, 120, 180]))).toBe(1);
    expect(words(draw([-120, -50, 10, 70, 130, 190]))).toBe(0);
  });
});
