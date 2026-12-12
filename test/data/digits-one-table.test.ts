// 比べの画面の桁は 1 つの表（format.ts の digitsOf、量の定義の桁）から（12/12 渡辺さん）。
// 前は、比べのまとめが全部の行を小数 1 桁にし、比べる表は単位の桁（湿度・気圧は整数）だったので、
// 同じ 2 日の差が表で「±0」、まとめで「+0.8」と違って出た。差が 0 のときも桁をそろえる（±0.0）。
// 期待値は固定の答え（関数から作らない）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { boardDiffCell } from "../../src/compareBoardRead";
import { digitsOf, signedDiff } from "../../src/design/format";
import { summaryCells } from "../../src/ui/chartDiff";

describe("桁の表（量の定義の桁）", () => {
  it("単位ごとの桁は固定の答えのとおり", () => {
    const want: Record<string, number> = { "℃": 1, mm: 1, "%": 0, "m/s": 1, hPa: 1, "MJ/㎡": 1, h: 1, "µg/m³": 0, km: 1 };
    const got = Object.fromEntries(Object.keys(want).map((u) => [u, digitsOf(u)]));
    // 1 行の文字で比べる（落ちたとき、受け取った側に全部の単位が出るように。12/13 完了審査 T-01：オブジェクトは途中で切られる）
    const line = (o: Record<string, number>) => Object.entries(o).map(([u, d]) => `${u}:${d}`).join(" ");
    expect(line(got)).toBe(line(want));
  });
});

describe("表とまとめで同じ 2 日の差は同じ文字", () => {
  const cases: { key: string; unit: string; a: number; b: number; diff: string }[] = [
    { key: "pMax", unit: "hPa", a: 1016.4, b: 1015.6, diff: "+0.8" },
    { key: "humidity", unit: "%", a: 62.4, b: 61.6, diff: "±0" },
    { key: "humidity", unit: "%", a: 63, b: 61, diff: "+2" },
    { key: "max", unit: "℃", a: 15.3, b: 15.3, diff: "±0.0" },
    { key: "pmMean", unit: "µg/m³", a: 12.4, b: 9.6, diff: "+2" },
    { key: "pMin", unit: "hPa", a: 1009.95, b: 1010.04, diff: "±0.0" },
  ];
  it.each(cases)("$key $a と $b → $diff", ({ key, unit, a, b, diff }) => {
    const board = boardDiffCell(a, b, unit, () => true).text;
    const summary = summaryCells(key, a, b, digitsOf(unit)).diff;
    expect([board, summary].join(" / ")).toBe(`${diff} / ${diff}`);
  });
});

describe("差が 0 のときも桁をそろえる", () => {
  it("1 桁の量は ±0.0、整数の量は ±0", () => {
    expect([signedDiff(10, 10, 1), signedDiff(10.04, 9.96, 1), signedDiff(62, 62, 0), signedDiff(1016.3, 1016.3, "hPa")].join(" ")).toBe("±0.0 ±0.0 ±0 ±0.0");
  });
});

// 見張り（弱い守り。数に入れない）：まとめの行の桁を部品の中で数で決めない。決めると表とずれる。
// 本当の守り（描画したまとめの行の桁）は、比べの台帳の穴「まとめの行が表と同じ桁か」で埋める。
describe("まとめの部品が桁を数で書かない", () => {
  // 構造の見張り（桁を直書きしない）。数の守りには数えない（12/12 rd-1e 弱い試験の仕分け 5、目的を書いて残す）。
  it("CompareSummary の行に digits: <数> が無い", () => {
    const src = readFileSync(new URL("../../src/ui/CompareSummary.tsx", import.meta.url), "utf8");
    expect(src.match(/digits:\s*\d/g) ?? []).toEqual([]);
  });
});
