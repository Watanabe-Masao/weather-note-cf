// 露点の大きな動き・動かなかった時間・寒暖差と風の月の順位・3時間ごとの予報と記録
// （shared/claims/tenMoves.ts・monthTop.ts・threeHourly.ts と、その文、12/28）。値は作り物で、期待の数は手で数えた。
import { describe, expect, it } from "vitest";
import { moveFactsOf } from "../../scripts/lookback-move-facts";
import { monthTopOf } from "../../shared/claims/monthTop";
import { dewMoveOf, stillOf, type TenValueRow } from "../../shared/claims/tenMoves";
import { threeHourlyOf } from "../../shared/claims/threeHourly";
import type { WeatherRow } from "../../shared/types";

const DATE = "2026-12-06";
const clock = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${i % 6}0`;
/** 気温は i 番目（1〜144）の値。湿度 100% なら、露点は気温と同じ。 */
const day = (temp: (i: number) => number | null, over: Record<string, Partial<TenValueRow>> = {}): TenValueRow[] =>
  Array.from({ length: 144 }, (_, k) => ({ time: clock(k + 1), temp: temp(k + 1), humidity: 100, direction: "n" as const, ...over[clock(k + 1)] }));

describe("露点の動き", () => {
  it("MV1 1 時間でいちばん大きい下がりと上がりを、時刻と前後の風向つきで。一日の低い・高い時刻も", () => {
    // 12:00 まで 10℃、12:10〜13:00 に 0.5 ずつ下がって 7℃、18:10 に 8℃ へ上がったまま
    const c = dewMoveOf(day((i) => (i <= 72 ? 10 : i <= 78 ? 10 - 0.5 * (i - 72) : i <= 108 ? 7 : 8), { "13:00": { direction: "wnw" } }));
    expect(c).toMatchObject({ kind: "ok", fall: [{ from: "12:00", to: "13:00", a: 10, b: 7, d: -3, humidity: [100, 100], temp: [10, 7], wind: ["n", "wnw"] }], low: { v: 7 }, high: { v: 10 } });
    expect(c.kind === "ok" && [c.rise.length, c.rise[0], c.low.at.length]).toEqual([6, { from: "17:10", to: "18:10", a: 7, b: 8, d: 1, humidity: [100, 100], temp: [7, 8], wind: ["n", "n"] }, 31]);
  });
  it("MV2 湿度で露点が動く（気温が同じでも）。動かない日は、下がった所も上がった所も無い", () => {
    const c = dewMoveOf(day(() => 10, Object.fromEntries(Array.from({ length: 72 }, (_, i) => [clock(73 + i), { humidity: 50 }]))));
    expect(c.kind === "ok" && [c.fall[0]!.d, c.rise]).toEqual([-9.9, []]);
    expect(dewMoveOf(day(() => 10))).toMatchObject({ fall: [], rise: [] });
  });
  it("MV3 値の無い時刻が 1 つでもあれば、いちばんは言わない。144 行そろわない表も断る", () => {
    expect(dewMoveOf(day(() => 10, { "05:00": { humidity: null } }))).toEqual({ kind: "none", why: "gap" });
    expect(stillOf(day(() => 10, { "05:00": { temp: null } }))).toEqual({ kind: "none", why: "gap" });
    expect([dewMoveOf(day(() => 10).slice(1)), stillOf([])]).toEqual([{ kind: "none", why: "rows" }, { kind: "none", why: "rows" }]);
  });
});

/** 144 行のまま、01:00 が抜けて 00:50 が 2 つある表（数だけを見ると通り、00:50〜02:00 の 70 分を 1 時間と言う）。 */
const twice = (rows: TenValueRow[]) => rows.map((r) => (r.time === "01:00" ? { ...r, time: "00:50" } : r));
it("MV12 144 行あっても、時刻が重なり 1 つ抜けた表・逆の順の表は断る", () => {
  const rows = day((i) => (i === 6 ? 20 : i === 12 ? 0 : 10));
  expect([dewMoveOf(twice(rows)), stillOf(twice(rows)), dewMoveOf([...rows].reverse())]).toEqual(Array(3).fill({ kind: "none", why: "rows" }));
});

describe("気温が動かなかった時間", () => {
  it("MV4 0.5℃ の幅の中のいちばん長い続き。ちょうど 0.5℃ は入れ、0.6℃ は入れない", () => {
    // 1 回ごとに 0.6 ずつ動く中に、10.0〜10.5 が 7 回（1 時間）
    const c = stillOf(day((i) => (i >= 60 && i <= 66 ? 10 + (i % 2) * 0.5 : 20 + (i % 2) * 0.6)));
    expect(c).toEqual({ kind: "ok", longest: [{ from: "10:00", to: "11:00", minutes: 60, low: 10, high: 10.5 }] });
  });
  it("MV5 同じ長さは全部。ゆっくり下がり続ける日は、短い続きしか無い", () => {
    const two = stillOf(day((i) => ([20, 21, 22, 50, 51, 52].includes(i) ? 5 : i % 2 ? 10 : 20)));
    expect(two.kind === "ok" && two.longest.map((s) => [s.from, s.to, s.minutes])).toEqual([["03:20", "03:40", 20], ["08:20", "08:40", 20]]);
    const slow = stillOf(day((i) => 30 - i * 0.1));
    expect(slow.kind === "ok" && slow.longest[0]!.minutes).toBe(50);
  });
});

describe("月の中の順位", () => {
  const of = (vs: (number | null)[]) => monthTopOf({ date: `2026-12-${String(vs.length).padStart(2, "0")}`, item: "gust", valueOf: (d) => vs[+d.slice(8) - 1] ?? null });
  it("MV6 月の 1 日からこの日まで。並んだ日数はこの日を数えない", () => {
    expect(of([12.1, 9, 15.5, 12.1])).toMatchObject({ kind: "ok", from: "2026-12-01", n: 4, v: 12.1, high: 2, low: 2, same: 1, top: { high: [["2026-12-03", 15.5], ["2026-12-01", 12.1], ["2026-12-04", 12.1], ["2026-12-02", 9]] } });
  });
  it("MV7 値の無い日があれば、何番目とは言わない", () => {
    expect([of([12, null, 13]), of([12, 13, null])]).toEqual([{ kind: "none", why: "gap" }, { kind: "none", why: "noValue" }]);
  });
});

const hour = (date: string, n: number, x: Partial<WeatherRow> = {}) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, rain: 0, weather: "晴れ", ...x }) as unknown as WeatherRow;
const rows = (over: Record<number, Partial<WeatherRow>> = {}) => [hour("2026-12-05", 24, { temp: 6.5 }), ...Array.from({ length: 24 }, (_, i) => hour(DATE, i + 1, over[i + 1]))];
const TEMP = [8, 8, 7, 11, 14, 14, 10, 9].map((v, i) => ({ hour: i * 3, v }));
const SKY = ["雨", "くもり", "くもり", "晴れ", "晴れ", "晴れ", "晴れ", "晴れ"].map((v, i) => ({ hour: i * 3, v }));

describe("3 時間ごとの予報と記録", () => {
  it("MV8 気温は同じ時刻どうし（0 時は前の日の 24 時）、天気はその時刻からの 3 時間の記録と並べる", () => {
    const c = threeHourlyOf({ date: DATE, temp: TEMP, weather: SKY, rows: rows({ 1: { rain: 0.5, weather: "雨" }, 3: { rain: 1.5, weather: "雨" }, 4: { rain: 9 } }) });
    expect(c.kind === "ok" && [c.temp[0], c.temp[1], c.widest.map((t) => [t.hour, t.d]), c.sky[0], c.sky[1]!.wet]).toEqual([
      { hour: 0, forecast: 8, observed: 6.5, d: -1.5 },
      { hour: 3, forecast: 8, observed: 10, d: 2 },
      [[12, -4], [15, -4]],
      { hour: 0, forecast: "雨", sky: ["雨", "晴れ", "雨"], wet: { n: 2, mm: 2 } },
      { n: 1, mm: 9 },
    ]);
  });
  it("MV13 予報が 8 つあっても、時刻が重なり 1 つ抜けていれば断る", () => {
    const off = (xs: { hour: number }[]) => xs.map((s) => (s.hour === 3 ? { ...s, hour: 0 } : s));
    const none = { kind: "none", why: "noForecast" };
    expect(threeHourlyOf({ date: DATE, temp: off(TEMP) as typeof TEMP, weather: SKY, rows: rows() })).toEqual(none);
    expect(threeHourlyOf({ date: DATE, temp: TEMP, weather: off(SKY) as typeof SKY, rows: rows() })).toEqual(none);
  });
  it("MV9 記録の無い時刻は分からないまま残し、いちばん大きい差を言わない。予報が 8 つそろわなければ断る", () => {
    const c = threeHourlyOf({ date: DATE, temp: TEMP, weather: SKY, rows: rows({ 6: { temp: null, rain: null, weather: null } }) });
    expect(c.kind === "ok" && [c.temp[2]!.d, c.widest, c.sky[1]!.wet, c.sky[1]!.sky]).toEqual([null, [], null, ["晴れ", "晴れ", null]]);
    expect(threeHourlyOf({ date: DATE, temp: TEMP.slice(1), weather: SKY, rows: rows() })).toEqual({ kind: "none", why: "noForecast" });
  });
});

describe("書く役が読む文", () => {
  const facts = (x: Partial<Parameters<typeof moveFactsOf>[0]> = {}) => moveFactsOf({ date: DATE, ten: day((i) => (i <= 72 ? 10 : 7)), hours: rows(), valueOf: () => (d) => +d.slice(8), threeHourly: { temp: TEMP, weather: SKY }, ...x });
  const said = (fs: ReturnType<typeof facts>) => fs.map((f) => (f.ok ? (f.claim as { 言えること: string[] }).言えること : `×${f.why}`));
  it("MV10 大きさ・時刻・風向を並べ、わけも「急に」も書かない", () => {
    const all = said(facts());
    expect(all[0]).toEqual(["1時間でいちばん大きく下がったのは3.0℃で、同じ大きさの1時間が6個ある", "1時間で上がった所は無い", "一日でいちばん低いのは12:10など72回の7.0℃、いちばん高いのは00:10など72回の10.0℃"]);
    expect(all[1]).toEqual(["気温の動きが0.5℃の幅の中におさまった、いちばん長い続き：00:10から12:00（11時間50分、10.0〜10.0℃）、12:10から24:00（11時間50分、7.0〜7.0℃）"]);
    expect(all[2]).toEqual(["12月1日からこの日までの6日のうち、大きい方から1番目。大きい方から：6日 6.0℃、5日 5.0℃、4日 4.0℃"]);
    expect((all[5] as string[])[0]).toContain("0時 予報8℃・記録6.5℃（1.5℃低い）");
    expect((all[5] as string[])[2]).toContain("0〜3時 予報「雨」・記録 晴れ→晴れ→晴れ（0.5mm以上の雨は無い）");
    const tied = said(facts({ valueOf: () => (d) => [9, 8, 7, 5, 6, 7][+d.slice(8) - 1]! }));
    expect((tied[2] as string[])[0], "並んだこの日も落とさない").toBe("12月1日からこの日までの6日のうち、大きい方から3番目に並ぶ（同じ値の日がほかに1日）。大きい方から：1日 9.0℃、2日 8.0℃、3日 7.0℃、6日 7.0℃");
    expect(JSON.stringify(all)).not.toMatch(/急|ので|当た|外れ/);
  });
  it("MV14 いちばん大きい所の始まりと終わりの湿度・気温・風向を、始まり→終わりの順に添える", () => {
    // 08:30 と 09:30 は 2026-11-29 の原本の値（8.6℃・71%・西南西 → 12.2℃・40%・西）。ほかは、この 1 時間より大きく動かない作り物
    const ten = day(() => 10, { ...Object.fromEntries(Array.from({ length: 144 }, (_, k) => [clock(k + 1), { humidity: 55 }])), "08:30": { temp: 8.6, humidity: 71, direction: "wsw" }, "09:30": { temp: 12.2, humidity: 40, direction: "w" } });
    expect((said(facts({ ten, valueOf: () => () => null }))[0] as string[])[0]).toBe("1時間でいちばん大きく下がったのは4.6℃で、08:30の3.6℃から09:30の-1.0℃（湿度 71%→40%、気温 8.6℃→12.2℃、風向 西南西→西）");
  });
  it("MV11 取れなかった物は、わけつきで残す", () => {
    expect(said(facts({ ten: [], valueOf: () => () => null, threeHourly: null }))).toEqual([
      "×10分ごとの表が取れていないか、144行そろっていない", "×10分ごとの表が取れていないか、144行そろっていない", "×この日の値が無い", "×この日の値が無い", "×この日の値が無い", "×前の日17時の、3時間ごとの予報が8つそろっていない",
    ]);
  });
});
