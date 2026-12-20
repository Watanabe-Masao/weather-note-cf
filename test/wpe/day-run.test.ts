// 前の日より下がった（上がった）日の続き（shared/wpe/ops/dayRun.ts、day.run@1）と、続きの芯（runBack）の試験。
// 12/20 渡辺さん：続き型を 1 つに（雨なしの続きと同じ数え方）、差 0 の日は続きを切る。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { meaningOf } from "../../shared/wpe/ledger";
import { run } from "../../shared/wpe/op";
import { dayRun } from "../../shared/wpe/ops/dayRun";
import { runBack } from "../../shared/wpe/ops/runBack";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Series, Shortage } from "../../shared/wpe/types";

const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const D = dates("2026-11-01", 7); // 差は 11/2〜11/7
const FRAME = { from: "2026-11-01", to: "2026-11-08" };
const series = (max: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): Series =>
  seriesOfDayRows("day.max", D.map((d, i) => ({ date: d, row: max[i] == null ? null : row(d, { max: max[i]!, ...o(d) }), fixed: true, fetchedAt: "2026-12-07T09:00" })), FRAME).series;
const down = (max: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => runA(dayRun, series(max, o), { up: 0 } as never);
const up = (max: (number | null)[]) => runA(dayRun, series(max), { up: 1 } as never);

describe("続きの芯 runBack", () => {
  const st = (xs: (boolean | null)[]) => runBack(xs.map((state, i) => ({ t: D[i]!, state })));
  it("そろったとき：n ＝ most、edge は反対の日", () => {
    expect(st([true, false, true, true])).toEqual({ n: 2, most: 2, edge: D[1], unknownDays: 0, exact: true });
  });
  it("分からない日に当たったら n はそこで止まり、most は反対の日の手前まで数える", () => {
    expect(st([false, true, null, true])).toEqual({ n: 1, most: 3, edge: D[0], unknownDays: 1, exact: false });
  });
  it("反対の日が無ければ上は開く（most・edge を持たない）", () => {
    expect(st([true, true])).toEqual({ n: 2, unknownDays: 0, exact: false });
  });
  it("最後の日が分からなければ n ＝ 0（下限）", () => {
    expect(st([false, null])).toEqual({ n: 0, most: 1, edge: D[0], unknownDays: 1, exact: false });
  });
});

describe("day.run：下がった日の続き", () => {
  it("「11/3 から 4 日つづけて下がった」：値は 5 日分、n は下がった日の数", () => {
    const f = down([10, 12, 14, 13, 12, 11, 10]).finding!;
    // 11/3 は上がった（12→14）日＝edge で、続きの始まりの値。11/4〜11/7 の 4 日が下がった
    expect(f.claim).toMatchObject({ n: 4, most: 4, edge: "2026-11-03", unknownDays: 0, expected: 6, used: 6 });
    expect(f.lower ?? []).toEqual([]);
  });
  it("同じ値（差 0）の日で続きを切る（12/20 渡辺さん）", () => {
    expect(down([15, 14, 13, 13, 12, 11, 10]).finding!.claim).toMatchObject({ n: 3, edge: "2026-11-04" });
  });
  it("0.1 に丸めると同じになる日も切る（14.04 と 13.96 はどちらも 14.0）", () => {
    expect(down([16, 15, 14.04, 13.96, 13, 12, 11]).finding!.claim).toMatchObject({ n: 3, edge: "2026-11-04" });
  });
  it("最後の日が上がっていれば n ＝ 0 の確定（edge は最後の日）", () => {
    expect(down([15, 14, 13, 12, 11, 10, 12]).finding!.claim).toMatchObject({ n: 0, most: 0, edge: "2026-11-07" });
  });
  it("欠けた日があると n は下限、most は上限", () => {
    const f = down([10, 12, 11, null, 9, 8, 7]).finding!;
    // 11/4（値なし）と 11/5（前の日が分からない）が分からない step。11/6・11/7 は確か
    expect(f.claim).toMatchObject({ n: 2, most: 5, edge: "2026-11-02", unknownDays: 2 });
    expect(f.lower).toEqual(["n"]);
    expect(f.upper).toEqual(["most"]);
  });
  it("予報の行は分からない step（観測の続きに予報を混ぜない）", () => {
    const f = down([15, 14, 13, 12, 11, 10, 9], (d) => (d === "2026-11-07" ? { type: "forecast" } : {})).finding!;
    // 11/7 の step だけが分からない。その前は全部下がっているので、反対の日が無く上は開く
    expect(f.claim).toMatchObject({ n: 0, unknownDays: 1 });
    expect(f.claim).not.toHaveProperty("edge");
    expect(f.lower).toEqual(["n"]);
  });
  it("資料不足の日は分からない step", () => {
    const f = down([15, 14, 13, 12, 11, 10, 9], (d) => (d === "2026-11-04" ? { quality: { max: "insufficient" } } : {})).finding!;
    // 11/4 と 11/5（前の日が分からない）が分からない step。確かなのは 11/6・11/7
    expect(f.claim).toMatchObject({ n: 2, unknownDays: 2 });
  });
  it("系列の日が飛べば断る・終わりの日が期間の最後でなければ断る", () => {
    const s = series([15, 14, 13, 12, 11, 10, 9]);
    expect(() => run(dayRun, { ...s, points: s.points.filter((_, i) => i !== 3) })).toThrow(/日が飛んだ/);
    expect(() => run(dayRun, { ...s, points: s.points.slice(0, 6) })).toThrow(/期間の最後でない/);
  });
  it("終わりの日が取得の時点で終わっていなければ断る", () => {
    const s = series([15, 14, 13, 12, 11, 10, 9]);
    expect(() => run(dayRun, { ...s, asOf: { ...s.asOf!, cutoff: "2026-11-07T15:00" } })).toThrow(/終わっていない/);
  });
  it("系列が 2 日に満たなければ足りない", () => {
    const s = series([15, 14, 13, 12, 11, 10, 9]);
    expect(runA(dayRun, { ...s, frame: { from: "2026-11-07T00:00", to: "2026-11-08T00:00" }, points: s.points.slice(6) }).short).toBeTruthy();
  });
});

describe("day.run：上がった日の続き", () => {
  it("up ＝ 1 なら上がった日を数え、下がった日・同じ日で切る", () => {
    expect(up([10, 9, 11, 12, 13, 13, 14]).finding!.claim).toMatchObject({ n: 1, edge: "2026-11-06" });
    expect(up([10, 9, 11, 12, 13, 14, 15]).finding!.claim).toMatchObject({ n: 5, edge: "2026-11-02" });
  });
});

describe("台帳", () => {
  it("最高気温の下がる・上がるの 2 つが day.run@1", () => {
    expect([meaningOf("run.maxDown"), meaningOf("run.maxUp")].map((m) => [m?.op, m?.var, m?.params?.up])).toEqual([
      ["day.run@1", "day.max", 0],
      ["day.run@1", "day.max", 1],
    ]);
  });
});
