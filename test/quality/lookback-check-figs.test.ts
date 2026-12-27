// 記事の図と表の値を、材料の時刻・日・項目まで合わせて照らす検査（scripts/lookback-check-figs.mjs、決まり：docs/lookback.md 2-2 章）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { checkFigs } from "../../scripts/lookback-check-figs.mjs";

const at = (o: Record<number, unknown>, rest: unknown = null) => Array.from({ length: 24 }, (_, i) => o[i + 1] ?? rest);
const data = {
  name: "高知", date: "2026-12-24",
  day: { max: 16, min: 8.3, rain: 32.5, sun: 2.1 },
  days: [{ date: "2026-12-23", max: 13, min: 5 }],
  hours: {
    temp: at({ 5: 9.4, 6: 11.1 }, 10), dew: at({ 5: 6.7, 6: 3.2 }, 1), wind: at({ 5: 1.8, 6: 7.1 }, 2), direction: at({ 5: "北北西", 6: "北" }, "西"),
    weather: at({ 5: "曇", 6: "晴れ" }, "曇"), sun: at({ 9: 0.5 }), rain: at({ 18: 4.5, 23: 28 }, 0), rainMark: at({ 18: "wet", 20: "trace", 23: "wet" }, "none"),
  },
  prevHours: { temp: at({ 5: 4 }, 3), dew: at({ 5: 1.5 }, 1) },
  neighbors: [{ name: "宿毛", temp: at({ 5: 12 }, 11) }],
  records: { items: [{ key: "max", dir: "high", prev: { v: 23.5 } }, { key: "min", dir: "high", prev: { v: 16.9 } }] },
  facts: [
    { type: "rainRangeOf", ok: true, claim: { rank: { days: [["2021-11-22", 40], ["2021-12-01", 1.5], ["2022-11-29", 37.5]] } } },
    { type: "seasonSpreadOf", ok: true, claim: { item: "range", v: 7.7, place: { middle: [9.45, 12.3] } } },
    { type: "usualOf", ok: true, claim: { scale: { key: "max", usual: [11.9, 15.8] } } },
  ],
};
const run = (find: unknown, posFig: unknown = undefined, d: unknown = data) => checkFigs({ date: "2026-12-24", find: { fig: find }, posFig }, d) as { fail: { where: string; msg: string }[]; unread: number };
const table = (cols: string[], ...rows: string[][]) => run({ kind: "table", cols, rows });
const split = (parts: unknown[], d: unknown = data) => run({ kind: "split", unit: "mm", parts }, undefined, d);
type Part = { label: string; v: number; hours: number };
const parts = (): Part[] => [{ label: "18時まで（18時間）", v: 4.5, hours: 18 }, { label: "18時から24時（6時間）", v: 28, hours: 6 }];
const rank = (patch: object = {}) => run(undefined, { cap: "最近5年の、12月24日の前後30日の雨の日", graph: { kind: "rank", unit: "mm", vals: [40, 37.5, 1.5], v: 32.5, at: 2, ...patch } });
const ruler = (cap: string, v: number, band: number[], counted?: string) => run(undefined, { cap, counted, graph: { kind: "ruler", unit: "℃", v, band } });
const CLEAN = { fail: [], unread: 0 };

describe("図と表の値の照らし", () => {
  it("表：時刻と列の値が材料と合えば何も出さない", () => {
    expect(table(["時刻", "風向", "風速(m/s)", "気温(℃)", "露点℃", "天気の記録"], ["5時", "北北西", "1.8", "9.4", "6.7", "くもり"], ["6時", "北", "7.1", "11.1", "3.2", "晴れ"])).toEqual(CLEAN);
    expect(table(["時刻", "風", "気温/露点", "12月23日の露点", "宿毛(℃)", "高知(℃)"], ["5時", "北北西1.8m/s", "9.4℃/6.7℃", "1.5℃", "12.0", "9.4"])).toEqual(CLEAN);
  });
  it("表：5時と6時の気温を入れ替えると、両方が落ちる", () => {
    expect(table(["時刻", "気温(℃)"], ["5時", "11.1"], ["6時", "9.4"]).fail).toHaveLength(2);
  });
  it("表：列・向き・天気・周りの地点・前の日の取り違えも落ちる", () => {
    for (const [col, v] of [["露点(℃)", "9.4"], ["風", "北1.8m/s"], ["天気の記録", "晴れ"], ["宿毛(℃)", "9.4"], ["12月23日の露点", "6.7"]] as const) expect(table(["時刻", col], ["5時", v]).fail, col).toHaveLength(1);
  });
  it("表：数が合っていても、列の名前か値の単位が違えば落ちる", () => {
    expect(table(["時刻", "気温(%)"], ["5時", "9.4"]).fail).toEqual([{ where: "find.fig", msg: "5時の気温の単位が「%」（この項目は ℃）" }]);
    for (const [col, v] of [["風速(℃)", "1.8"], ["風(mm)", "北北西1.8"], ["雨(%)", "0.0"], ["露点", "6.7%"]] as const) expect(table(["時刻", col], ["5時", v]).fail, col).toHaveLength(1);
    expect(table(["時刻", "雨(mm)", "日照(時間)"], ["9時", "0.0mm", "0.5時間"])).toEqual(CLEAN);
  });
  it("表：雨の「降らず」と「0.5mm未満」は、印で分ける", () => {
    expect(table(["時刻", "雨"], ["19時", "降らず"], ["20時", "0.5mm未満"], ["23時", "28.0mm"])).toEqual(CLEAN);
    expect(table(["時刻", "雨"], ["20時", "降らず"], ["19時", "0.5mm未満"]).fail).toHaveLength(2);
  });
  it("表：読めない時刻・列・値の無い所は、落とさず数える", () => {
    expect(table(["時刻", "気温(℃)", "12月20日の露点"], ["5時30分", "11.6", "1.0"], ["5時", "9.4", "1.0"])).toEqual({ fail: [], unread: 3 });
    expect(table(["時刻", "日照(時間)"], ["5時", "0.0"])).toEqual({ fail: [], unread: 1 });
    expect(table(["長い順", "日照"], ["1番目", "10.2時間"])).toEqual({ fail: [], unread: 1 });
  });
  it("2点の図：記録と最高・最低を取り違えると落ちる", () => {
    const rec = (hi: number, lo: number) => run({ kind: "points", unit: "℃", items: [
      { label: "最高気温の高い方", from: 23.5, to: hi, fromLabel: "それまでの12月の記録", toLabel: "この日" },
      { label: "最低気温の高い方", from: 16.9, to: lo, fromLabel: "それまでの12月の記録", toLabel: "この日" }] });
    expect(rec(16, 8.3)).toEqual(CLEAN);
    expect(rec(8.3, 16).fail).toHaveLength(2);
  });
  it("2点の図：時刻は、名前の項目と日で読む", () => {
    const two = (label: string, from: number, to: number, fromLabel = "5時", toLabel = "6時") => run({ kind: "points", unit: "℃", items: [{ label, from, to, fromLabel, toLabel }] });
    expect(two("露点", 6.7, 3.2)).toEqual(CLEAN);
    expect(two("前の夜（12月23日）", 4, 3)).toEqual(CLEAN);
    expect(two("12月23日", 5, 13, "最低", "最高")).toEqual(CLEAN);
    expect(two("気温", 6.7, 3.2).fail).toHaveLength(2);
    expect(two("12月23日", 13, 5, "最低", "最高").fail).toHaveLength(2);
  });
  it("分けた図：名前の反転と、長さの違いは落ちる", () => {
    expect(split(parts())).toEqual(CLEAN);
    const [a, b] = parts() as unknown as [Part, Part];
    expect(split([{ ...a, label: b.label }, { ...b, label: a.label }]).fail.length).toBeGreaterThanOrEqual(2);
    expect(split([{ ...a, hours: 17 }, b]).fail).toHaveLength(1);
  });
  it("分けた図：名前に時刻が無ければ、長さの順に読む", () => {
    const [a, b] = parts() as unknown as [Part, Part];
    expect(split([{ ...a, label: "昼まで" }, { ...b, label: "夜" }])).toEqual(CLEAN);
    expect(split([{ ...a, label: "昼まで", v: 5 }, { ...b, label: "夜" }]).fail).toHaveLength(1);
  });
  it("分けた図：欠けた時刻を 0mm と読まず、落としもしない", () => {
    const gap = { ...data, hours: { ...data.hours, rain: at({ 18: 4.5, 23: 28, 3: undefined }, null) } };
    expect(split(parts(), gap)).toEqual({ fail: [], unread: 2 });
  });
  it("順位の図：置き場所と、比べる日の値", () => {
    expect(rank()).toEqual(CLEAN);
    expect(rank({ at: 1 }).fail).toHaveLength(1);
    expect(rank({ vals: [40, 37.5, 2.5] }).fail).toHaveLength(1);
    expect(rank({ vals: [40, 37.5] }).fail).toHaveLength(1);
  });
  it("物差しの図：この日の値と帯。書く役が数えた帯は数えるだけ", () => {
    expect(ruler("一日の寒暖差を、この時季の幅に置いた図", 7.7, [9.5, 12.3])).toEqual(CLEAN);
    expect(ruler("最高気温を、この時季の幅に置いた図", 16, [11.9, 15.8])).toEqual(CLEAN);
    expect(ruler("最高気温を、この時季の幅に置いた図", 8.3, [0.9, 4.4]).fail).toHaveLength(3);
    expect(ruler("一日の寒暖差を、選んだ45日の幅に置いた図", 7.7, [1, 2], "数え方")).toEqual({ fail: [], unread: 3 });
  });
});
