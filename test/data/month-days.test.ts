// 月の初めからの日数と、1978 年からの同じ月・同じ日数の中の順位（shared/claims/monthDays.ts、12/26）。期待の数は手で数えた。
// ふだんの日は雨 0mm・最高 20℃・最低 10℃（どの線にも当てはまらない）で、書いた日だけ別の値。
import { describe, expect, it } from "vitest";
import { monthDaysOf, type MonthLineId } from "../../shared/claims/monthDays";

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
    expect(line("rainDay", "2026-12-13", { rain: { "2026-12-04": null } })).toEqual({ id: "rainDay", days: null, rank: null, say: null });
    expect(line("rainDay", "2026-12-13", { rain: { "1984-12-04": null } }).rank).toMatchObject({ years: 48, left: 1 });
    // 1978〜2027 年の 50 年のうち、うるう年は 1980〜2024 の 12 年
    expect(line("rainDay", "2028-02-29", {}).rank).toMatchObject({ years: 13, left: 38 });
    expect(all("2026-12-13", { rain: { "1984-12-04": undefined } })).toEqual({ kind: "none", why: "history" });
    expect(all("2026-12-13", {}, "47662")).toEqual({ kind: "none", why: "station" });
  });
});
