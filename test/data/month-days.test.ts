// 月の初めからの日数と、1978 年からの同じ月・同じ日数の中の順位（shared/claims/monthDays.ts、12/26）。期待の数は手で数えた。
// ふだんの日は雨 0mm・最高 20℃・最低 10℃（どの線にも当てはまらない）で、書いた日だけ別の値。
import { describe, expect, it } from "vitest";
import { monthDaysOf, monthDryRunOf, type MonthLineId } from "../../shared/claims/monthDays";

type Over = Partial<Record<"max" | "min" | "rain", Record<string, number | null | undefined>>>;
const all = (date: string, over: Over, station = "47893") =>
  monthDaysOf({ station, date, past: (d, k) => { if (d > date) throw new Error(`後の日を読んだ：${d}`); return d in (over[k] ?? {}) ? over[k]![d] : { rain: 0, max: 20, min: 10 }[k]; } });
const line = (id: MonthLineId, ...a: Parameters<typeof all>) => {
  const c = all(...a);
  if (c.kind !== "ok") throw new Error(c.why);
  return c.lines.find((l) => l.id === id)!;
};
const days = (year: number, month: string, ...ds: number[]) => ds.map((d) => `${year}-${month}-${String(d).padStart(2, "0")}`);
const rain = (...ds: string[]) => Object.fromEntries(ds.map((d) => [d, 1]));

describe("月の初めからの日数", () => {
  it("MD1 月の初めからこの日までだけを数え、線はちょうどを雨の日に入れ、5.0℃ を 5℃ 未満に入れない", () => {
    const over = { rain: { "2026-11-30": 9, "2026-12-01": 1, "2026-12-05": 0.9, "2026-12-13": 3 }, min: { "2026-12-02": 5, "2026-12-03": 4.9 } };
    expect(line("rainDay", "2026-12-13", over).days).toEqual(["2026-12-01", "2026-12-13"]);
    expect(line("min5", "2026-12-13", over).days).toEqual(["2026-12-03"]);
    expect(all("2026-12-13", over)).toMatchObject({ of: 13 });
  });
  it("MD2 これまでの年は、同じ日数だけで比べる（その年の、この日より後の日は入れない）", () => {
    // この年 3 日。2000 年は 13 日までに 4 日、2001 年は 3 日、2002 年は 13 日までは 2 日で 14 日から 5 日
    const over = { rain: rain(...days(2026, "12", 3, 6, 7), ...days(2000, "12", 1, 2, 3, 4), ...days(2001, "12", 1, 2, 13), ...days(2002, "12", 1, 2, 14, 15, 16, 17, 18)) };
    expect(line("rainDay", "2026-12-13", over)).toMatchObject({ rank: { high: 2, low: 47, same: 1, years: 49, left: 0 }, say: "high" });
  });
  it("MD3 年どうしの順位を言うのは、10 日目から・3 番目まで・同じ数の年が 2 つ以下のときだけ", () => {
    const now = days(2026, "12", 1, 2, 3);
    expect(line("rainDay", "2026-12-09", { rain: rain(...now) }).say, "9 日目").toBeNull();
    expect(line("rainDay", "2026-12-10", { rain: rain(...now) }).say).toBe("high");
    const tie = (n: number) => ({ rain: rain(...now, ...Array.from({ length: n }, (_, i) => days(1990 + i, "12", 1, 2, 3)).flat()) });
    expect(line("rainDay", "2026-12-10", tie(2)).say).toBe("high");
    expect(line("rainDay", "2026-12-10", tie(3)).say, "同じ数の年が 3 つ").toBeNull();
    const more = (n: number) => ({ rain: rain(...now, ...Array.from({ length: n }, (_, i) => days(1990 + i, "12", 1, 2, 3, 4)).flat()) });
    expect(line("rainDay", "2026-12-10", more(2)).say).toBe("high");
    expect(line("rainDay", "2026-12-10", more(3)).say, "4 番目").toBeNull();
    // 1 日も無い年がこの年だけなら、少ない方から 1 番目
    const each = Array.from({ length: 48 }, (_, i) => days(1978 + i, "12", 5)).flat();
    expect(line("rainDay", "2026-12-10", { rain: rain(...each) })).toMatchObject({ days: [], rank: { low: 1, same: 0 }, say: "low" });
  });
  it("MD4 この月に値の無い日があれば言わない。値の無い年と、その日が無い年（2/29）は比べない。表に行が無ければ全部断る", () => {
    expect(line("rainDay", "2026-12-13", { rain: { "2026-12-04": null } })).toEqual({ id: "rainDay", days: null, rank: null, say: null, recent: null });
    expect(line("rainDay", "2026-12-13", { rain: { "1984-12-04": null } }).rank).toMatchObject({ years: 48, left: 1 });
    // 1978〜2027 年の 50 年のうち、うるう年は 1980〜2024 の 12 年
    expect(line("rainDay", "2028-02-29", {}).rank).toMatchObject({ years: 13, left: 38 });
    expect(all("2026-12-13", { rain: { "1984-12-04": undefined } })).toEqual({ kind: "none", why: "history" });
    expect(all("2026-12-13", {}, "47662")).toEqual({ kind: "none", why: "station" });
  });
});

describe("近い10年の平均（「1978年から」の順位に添える）", () => {
  const now = days(2026, "12", 1, 2, 3);
  it("この年の前の10年だけを、同じ日数で平均する。順位を言わない日は出さない", () => {
    // 2016 年は 2 日、2025 年は 1 日（13 日より後の日は入れない）。2015 年とこの年は入れない → 3 日 ÷ 10 年
    const over = { rain: rain(...now, ...days(2015, "12", 1, 2), ...days(2016, "12", 1, 2), ...days(2025, "12", 5, 20)) };
    expect(line("rainDay", "2026-12-13", over).recent).toEqual({ from: 2016, to: 2025, mean: 0.3 });
    expect(line("rainDay", "2026-12-09", over).recent, "9 日目").toBeNull();
  });
  it("10年のうち1年でも値の無い日があれば、平均を出さない", () => {
    expect(line("rainDay", "2026-12-13", { rain: { ...rain(...now), "2020-12-04": null } }).recent).toBeNull();
    expect(line("rainDay", "2026-12-13", { rain: { ...rain(...now), "2015-12-04": null } }).recent).not.toBeNull();
  });
});

describe("月の初めからの、雨の無い日のいちばん長い続き", () => {
  const run = (date: string, wet: Record<string, number | null | undefined>, station = "47893") => monthDryRunOf({ station, date, past: (d) => { if (d > date) throw new Error(`後の日を読んだ：${d}`); return d in wet ? wet[d] : 0; } });
  it("MR1 2026 年 12 月の本物の雨の日（3・6・7・10・13・14・17・20 日）で、21 日までのいちばん長い続きは 2 日。前の月から続く分は入れない", () => {
    const wet = rain(...days(2026, "12", 3, 6, 7, 10, 13, 14, 17, 20));
    expect(run("2026-12-21", wet)).toMatchObject({ of: 21, n: 2, runs: [{ from: "2026-12-01", to: "2026-12-02" }, { from: "2026-12-04", to: "2026-12-05" }, { from: "2026-12-08", to: "2026-12-09" }, { from: "2026-12-11", to: "2026-12-12" }, { from: "2026-12-15", to: "2026-12-16" }, { from: "2026-12-18", to: "2026-12-19" }], rank: { high: 49, low: 1, same: 0, years: 49, left: 0 }, say: "low" });
    expect(run("2026-12-12", { "2026-12-11": 0.9, "2026-12-04": 1 }), "0.9mm は雨の無い日、1mm は雨の日").toMatchObject({ n: 8, runs: [{ from: "2026-12-05", to: "2026-12-12" }] });
  });
  it("MR2 言ってよいのは、月の初めからの日数と同じ線（10 日目から・3 番目まで・同じ数の年が 2 つ以下）", () => {
    const wet = (n: number) => rain(...days(2026, "12", 3, 6, 9), ...Array.from({ length: n }, (_, i) => days(1990 + i, "12", 3, 6, 9)).flat());
    expect(run("2026-12-09", wet(0))).toMatchObject({ n: 2, say: null });
    expect(run("2026-12-10", wet(2))).toMatchObject({ n: 2, rank: { same: 2 }, say: "low" });
    expect(run("2026-12-10", wet(3))).toMatchObject({ say: null });
    expect(run("2026-12-10", {}), "どの年も雨が無い").toMatchObject({ n: 10, rank: { high: 1, same: 48 }, say: null });
    expect(run("2026-12-10", rain(...Array.from({ length: 48 }, (_, i) => days(1978 + i, "12", 5)).flat()))).toMatchObject({ n: 10, rank: { high: 1, same: 0 }, say: "high" });
  });
  it("MR3 この月に値の無い日があれば言わない。値の無い年は比べない。表に行が無ければ断る", () => {
    expect(run("2026-12-13", { "2026-12-04": null })).toEqual({ kind: "none", why: "noValue" });
    expect(run("2026-12-13", { "1984-12-04": null })).toMatchObject({ rank: { years: 48, left: 1 } });
    expect(run("2026-12-13", { "1984-12-04": undefined })).toEqual({ kind: "none", why: "history" });
    expect(run("2028-02-29", {})).toMatchObject({ rank: { years: 13, left: 38 } });
    expect(run("2026-12-13", {}, "47662")).toEqual({ kind: "none", why: "station" });
  });
});
