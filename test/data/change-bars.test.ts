// 前の日からの変わり幅（12/20 渡辺さん）：差のものさし（StandRulers の around）、日付の順の棒（ChangeBars）、言葉（changeWord）。
// 差の列と統計値は呼ぶ側が正本から渡す。ここは描き方と言葉の決まりだけを確かめる。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChangeBars, type ChangeDay, signed, signedTick } from "../../src/ui/ChangeBars";
import { type RulerRow, StandRulers } from "../../src/ui/StandRulers";
import { changeWord } from "../../src/ui/tempStanding";

const count = (s: string, what: string) => s.split(what).length - 1;

describe("言葉：差の向きの側から何番目か", () => {
  const ds = [-4.2, -1.0, 0.3, 2.5, 0, -5.1];
  it("下がった日は下がった方から、上がった日は上がった方から", () => {
    expect(changeWord(ds, -5.1)).toBe("いちばん大きく下がった");
    expect(changeWord(ds, -4.2)).toBe("下がった方から2番目");
    expect(changeWord(ds, 2.5)).toBe("いちばん大きく上がった");
    expect(changeWord(ds, 0.3)).toBe("上がった方から2番目");
  });
  it("少ししか下がっていない日も、上がった側からは言わない（下がっていないのに「上がった」と読ませない）", () => {
    expect(changeWord([-0.1, -3, -4, -5, 2], -0.1)).toBe("下がった方から4番目");
  });
  it("差が 0 なら「前の日と同じ」", () => {
    expect(changeWord(ds, 0)).toBe("前の日と同じ");
  });
  it("差の書き方：向きの印と小数 1 桁、0 は ±0", () => {
    expect([signed(-4.2), signed(3), signed(0)]).toEqual(["−4.2", "+3.0", "±0"]);
    expect([signedTick(-5), signedTick(10), signedTick(0)]).toEqual(["−5", "+10", "±0"]);
  });
});

describe("差のものさし（StandRulers の around）", () => {
  const rows: RulerRow[] = [{ key: "7", name: "この1週間", count: "6日の中で", lo: -4.2, q1: -1.9, median: -0.3, q3: 1.4, hi: 4.3, say: "いちばん大きく下がった" }];
  const s = renderToStaticMarkup(
    createElement(StandRulers, { rows, v: -4.2, forecast: false, color: "blue", label: "x", around: { self: "前の日から −4.2℃", tick: signedTick, ends: { low: "← 下がった", high: "上がった →", lowColor: "blue", highColor: "red" } } }),
  );
  it("0 に点線（字をまたぐ所だけ切れる）、左右の言葉、この日の数は渡した書き方", () => {
    expect(new Set([...s.matchAll(/data-zero="true" x1="([^"]+)"/g)].map((m) => m[1])).size).toBe(1);
    expect(s).toMatch(/data-end="low"[^>]*>← 下がった</);
    expect(s).toMatch(/data-end="high"[^>]*>上がった →</);
    expect(s).toMatch(/data-self-v[^>]*>前の日から −4\.2℃</);
  });
  it("目盛りは 0 を真ん中に左右同じ幅（±0 があり、両端の大きさが同じ）", () => {
    const ticks = [...s.matchAll(/class="chart-tick"[^>]*>([^<]*)</g)].map((m) => m[1]).filter((t) => /^[+−±]/.test(t));
    expect(ticks).toContain("±0");
    expect(ticks[0].replace("−", "")).toBe(ticks[ticks.length - 1].replace("+", "").replace("℃", ""));
  });
});

describe("日付の順の棒（ChangeBars）", () => {
  const days: ChangeDay[] = [
    { date: "2026-11-08", d: 1.2, v: 21.0, row: null },
    { date: "2026-11-09", d: null, v: null, row: null },
    { date: "2026-11-10", d: -4.2, v: 16.8, row: null },
  ];
  const s = renderToStaticMarkup(createElement(ChangeBars, { days, self: "2026-11-10", reach: 5, name: "最高", selfName: "この日", station: null, upColor: "red", downColor: "blue", label: "x" }));
  it("上がった日・下がった日の棒、差を作れない日は点線、見ている日だけ数", () => {
    expect(count(s, 'data-change="up"')).toBe(1);
    expect(count(s, 'data-change="down"')).toBe(1);
    expect(count(s, "data-none")).toBe(1);
    expect(s).toMatch(/data-self-v[^>]*>−4\.2</);
    expect(count(s, "data-self-v")).toBe(1);
  });
  it("どの日も押せる（日の数だけ押す所がある）。押す前は吹き出しを出さない", () => {
    expect(count(s, 'class="fig-hit"')).toBe(3);
    expect(s).not.toContain("float-note");
  });
});
