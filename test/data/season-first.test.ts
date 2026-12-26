// 季節の始まり（shared/claims/seasonFirst.ts、12/26 道B 順3）。期待の日と年の数は手で数えた。
// ふだんの日は最高 20℃・最低 10℃（どの線にも当てはまらない）で、書いた日だけ別の値。
import { describe, expect, it } from "vitest";
import { type FirstLineId, seasonFirstOf } from "../../shared/claims/seasonFirst";

type Over = Record<string, number | null | undefined>;
const all = (date: string, over: { max?: Over; min?: Over }, station = "47893") =>
  seasonFirstOf({ station, date, past: (d, k) => (d > date ? 99 : d in (over[k] ?? {}) ? over[k]![d] : k === "max" ? 20 : 10) });
const line = (id: FirstLineId, ...a: Parameters<typeof all>) => {
  const c = all(...a);
  if (c.kind !== "ok") throw new Error(c.why);
  return c.lines.find((l) => l.id === id)!;
};

describe("季節の始まり", () => {
  it("SA1 数え始めは、寒い側が 8/1・暖かい側が 1/1。線は未満と以上", () => {
    expect(line("winterDay", "2026-01-10", { min: { "2026-01-10": -0.1 } })).toMatchObject({ from: "2025-08-01", hit: true, first: true, firstRun: false, ago: null });
    expect(line("winterDay", "2026-01-10", { min: { "2026-01-10": 0 } })).toEqual({ id: "winterDay", side: "cold", from: "2025-08-01", hit: false, first: null, firstRun: null, ago: null, order: null });
    expect(line("winterDay", "2026-01-10", { min: { "2026-01-10": -1, "2025-12-20": -1 } }), "前の年の 12 月も同じ季節").toMatchObject({ first: false, ago: { days: 21, last: "2025-12-20" } });
    expect(line("min5", "2026-08-01", { min: { "2026-08-01": 4, "2026-07-31": 4 } }), "8/1 から新しい季節").toMatchObject({ from: "2026-08-01", first: true, ago: null });
    expect(line("summerDay", "2026-03-20", { max: { "2026-03-20": 25, "2025-11-01": 26 } }), "前の年の夏日は数えない").toMatchObject({ from: "2026-01-01", first: true });
  });
  it("SA2 はじめて 3 日続いた日は、ちょうど 3 日目の 1 度だけ", () => {
    const cold = (...d: number[]) => ({ min: Object.fromEntries(d.map((x) => [`2026-12-${String(x).padStart(2, "0")}`, 3])) });
    expect(line("min5", "2026-12-11", cold(10, 11)).firstRun).toBe(false);
    expect(line("min5", "2026-12-12", cold(10, 11, 12)).firstRun).toBe(true);
    expect(line("min5", "2026-12-13", cold(10, 11, 12, 13)).firstRun, "4 日目").toBe(false);
    expect(line("min5", "2026-12-22", cold(10, 11, 12, 20, 21, 22)).firstRun, "2 度目の 3 日続き").toBe(false);
    expect(line("min5", "2026-12-12", cold(10, 11, 12)).ago, "続いている日は 1 日ぶり（言う側で 14 日以上だけ出す）").toEqual({ days: 1, last: "2026-12-11" });
  });
  it("SA3 何日ぶりかは、前に当てはまった日からの日数。あいだに値の無い日があれば言わない", () => {
    const max = { "2026-12-08": 26.7, "2026-10-27": 25.1 };
    expect(line("summerDay", "2026-12-08", { max })).toMatchObject({ first: false, ago: { days: 42, last: "2026-10-27" }, order: null });
    expect(line("summerDay", "2026-12-08", { max: { ...max, "2026-11-05": null } })).toMatchObject({ first: false, ago: null });
    expect(line("summerDay", "2026-12-08", { max: { ...max, "2026-10-01": null } }), "前の日より前の欠けは関係ない").toMatchObject({ ago: { days: 42 } });
  });
  it("SA4 期間に値の無い日があれば、はじめて・はじめて 3 日続いたとは言わない。表に行が無ければ全部断る", () => {
    expect(line("min5", "2026-12-12", { min: { "2026-12-10": 3, "2026-12-11": 3, "2026-12-12": 3, "2026-11-20": null } })).toMatchObject({ first: false, firstRun: null });
    expect(line("min5", "2026-12-12", { min: { "2026-12-12": 3, "2026-11-20": null } })).toMatchObject({ first: null, firstRun: false, order: null });
    expect(line("min5", "2026-12-12", { min: { "2026-12-12": null } })).toMatchObject({ hit: null, first: null });
    expect(all("2026-12-12", { min: { "2026-12-12": 3, "2026-11-20": undefined } })).toEqual({ kind: "none", why: "history" });
    expect(all("2026-12-12", {}, "47662")).toEqual({ kind: "none", why: "station" });
  });
  it("SA5 早い・遅いの順：年をまたぐ月日の順で比べ、起きなかった年は遅い方に数え、値の無い年は比べない", () => {
    // 2025 年の季節（8/1〜）の 1/10。これまでの 1978〜2024 年の 47 年：12 月に起きた 2 年・同じ 1/10 の 1 年・2 月の 1 年・値の無い 1 年・起きなかった 42 年
    const min = { "2026-01-10": -1, "1980-12-01": -1, "1990-12-31": -1, "2001-01-10": -1, "2003-02-01": -1, "2010-09-09": null };
    expect(line("winterDay", "2026-01-10", { min }).order).toEqual({ early: 3, late: 44, years: 47, same: 1, left: 1 });
    // 暖かい側：起きた年のあとの欠けは関係ない
    expect(line("summerDay", "2026-04-11", { max: { "2026-04-11": 27, "2022-03-15": 25, "2022-06-01": null, "2020-05-10": 25 } }).order).toEqual({ early: 2, late: 48, years: 49, same: 0, left: 0 });
  });
  it("SA6 後の日は読まない", () => {
    expect(() => seasonFirstOf({ station: "47893", date: "2026-12-12", past: (d, k) => { if (d > "2026-12-12") throw new Error(d); return k === "min" && d === "2026-12-12" ? -1 : 10; } })).not.toThrow();
  });
});
