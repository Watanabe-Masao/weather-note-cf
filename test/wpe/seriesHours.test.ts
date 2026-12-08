// 時別の値の系列（seriesOfHours、WPE M3a、12/7）の試験。系列の性質（観測か予報か・取得元・期間・取得の時刻）を、呼ぶ側の申告ではなく
// 実際の行から付けること、行の時刻（24時＝翌日 0時）、欠測、入口（dataUseOf）と組み合わせ（runRainCool）にそのまま渡せることを確かめる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { dataUseOf } from "../../shared/wpe/gate";
import { runRainCool } from "../../shared/wpe/rainCool";
import { hourOfRow, type HourDay, seriesOfHours } from "../../shared/wpe/series";

const row = (date: string, n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...o });
/** 1日ぶんの時別の行（1〜24時）。temp・rain は時刻ごとの値（null は欄なし）。 */
const day = (date: string, temp: (h: number) => number | null, rain: (h: number) => number | null = () => 0, o: Partial<WeatherRow> = {}): HourDay => ({
  date,
  rows: Array.from({ length: 24 }, (_, i) => {
    const h = i + 1;
    const t = temp(h);
    const r = rain(h);
    return row(date, h, { ...(t === null ? {} : { temp: t }), ...(r === null ? {} : { rain: r }), quality: { temp: "normal", rain: "normal" }, ...o });
  }),
});
const DAY = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };
const WITH_PREV = { from: "2026-12-04T22:00", to: "2026-12-06T00:00" };

describe("行の時刻（区間の終わり）", () => {
  it("n は 1〜24。24 は翌日の 0 時（月・年の境目も）。それ以外は時別の行ではない", () => {
    expect(hourOfRow({ date: "2026-12-05", n: 1 })).toBe("2026-12-05T01:00");
    expect(hourOfRow({ date: "2026-12-05", n: 24 })).toBe("2026-12-06T00:00");
    expect(hourOfRow({ date: "2026-12-31", n: 24 })).toBe("2027-01-01T00:00");
    expect(hourOfRow({ date: "2026-02-28", n: 24 })).toBe("2026-03-01T00:00");
    for (const n of [0, 25, 1.5]) expect(hourOfRow({ date: "2026-12-05", n })).toBeNull();
  });
});

describe("時別の系列：性質は実際の行から付ける", () => {
  const prev = day("2026-12-04", (h) => 15 + h / 10);
  const today = day("2026-12-05", (h) => 15 - h / 10, (h) => (h === 15 ? 8.5 : 0));

  it("期間の点だけ（前の日の 23・24時を借りる）。観測・取得元・地点・取得の時刻が付く", () => {
    const s = seriesOfHours("hour.temp", [prev, today], WITH_PREV, { where: "47893", fetchedAt: "2026-12-07T09:00" });
    expect(s).toMatchObject({ var: "hour.temp", key: "temp", unit: "℃", grain: "1h", source: "jma.hourly", origin: "obs", where: "47893", frame: WITH_PREV, asOf: { cutoff: "2026-12-07T09:00" } });
    expect(s.points.map((p) => p.t).slice(0, 3)).toEqual(["2026-12-04T23:00", "2026-12-05T00:00", "2026-12-05T01:00"]);
    expect(s.points).toHaveLength(26);
    expect(s.points.at(-1)).toEqual({ t: "2026-12-06T00:00", val: { v: 12.6, unit: "℃", q: "normal", src: "JMA" } });
    // 前の日の 24 時の行が、その日の 0 時の点になる
    expect(s.points[1].val).toMatchObject({ v: 17.4 });
  });

  it("行の無い時間・欄の無い時間は欠測。値のある行だけで性質を決める", () => {
    const gap: HourDay = { date: "2026-12-05", rows: today.rows.filter((r) => r.n !== 10).map((r) => (r.n === 11 ? { ...r, rain: undefined } : r)) };
    const s = seriesOfHours("hour.rain", [gap], DAY);
    expect(s.points.find((p) => p.t === "2026-12-05T10:00")!.val).toEqual({ none: "absent" });
    expect(s.points.find((p) => p.t === "2026-12-05T11:00")!.val).toEqual({ none: "absent" });
    expect(s.points.find((p) => p.t === "2026-12-05T15:00")!.val).toMatchObject({ v: 8.5, unit: "mm" });
    expect(s).toMatchObject({ origin: "obs", source: "jma.hourly" });
  });

  it("予報の行は fc。観測と予報が混ざる・取得元が混ざるなら、書かない（入口が断る）", () => {
    const fc = day("2026-12-05", () => 10, () => 0, { type: "forecast", provider: "Open-Meteo" });
    expect(seriesOfHours("hour.temp", [fc], DAY)).toMatchObject({ origin: "fc", source: "open-meteo" });
    const mixed: HourDay = { date: "2026-12-05", rows: [...today.rows.slice(0, 12), ...fc.rows.slice(12)] };
    const m = seriesOfHours("hour.temp", [mixed], DAY);
    expect(m.origin).toBeUndefined();
    expect(m.source).toBeUndefined();
    expect(dataUseOf([m], undefined, "2026-12-07T09:00")).toEqual({ why: expect.stringContaining("出どころ") });
    const amedas: HourDay = { date: "2026-12-05", rows: today.rows.map((r) => (r.n > 20 ? { ...r, provider: "JMA-amedas" } : r)) };
    const a = seriesOfHours("hour.temp", [amedas], DAY);
    expect(a.origin).toBe("obs");
    expect(a.source).toBeUndefined();
  });

  it("日付の違う日に置かれた行（取り違え）は使わない", () => {
    const wrong: HourDay = { date: "2026-12-05", rows: prev.rows };
    expect(seriesOfHours("hour.temp", [wrong], DAY).points.every((p) => "none" in p.val)).toBe(true);
  });

  it("同じ時刻の行が 2 つあれば投げる（後の行で黙って上書きしない）", () => {
    const dup: HourDay = { date: "2026-12-05", rows: [...today.rows, { ...today.rows[14], temp: 99 }] };
    expect(() => seriesOfHours("hour.temp", [dup], DAY)).toThrow("同じ時刻の行が 2 つある：2026-12-05T15:00");
    // 前の日の 24 時と、その日の 0 時は別の行（日付が違えば使わない）
    expect(() => seriesOfHours("hour.temp", [prev, today], WITH_PREV)).not.toThrow();
  });

  it("日の変数・時刻の格子にそろわない期間は投げる（呼ぶ側の誤り）", () => {
    expect(() => seriesOfHours("day.max", [today], DAY)).toThrow("時別の変数ではない");
    expect(() => seriesOfHours("hour.temp", [today], { from: "2026-12-05T00:30", to: "2026-12-06T00:00" })).toThrow("格子");
    expect(() => seriesOfHours("hour.temp", [today], { from: "2026-12-06T00:00", to: "2026-12-05T00:00" })).toThrow("格子");
  });
});

describe("入口と組み合わせに、そのまま渡せる", () => {
  const prev = day("2026-12-04", () => 18);
  // 15時に 8.5 mm、13時 18℃ → 15時 13.8℃（2時間で −4.2℃）
  const today = day("2026-12-05", (h) => (h <= 13 ? 18 : h === 14 ? 16 : 13.8), (h) => (h === 15 ? 8.5 : h === 14 ? 2 : 0));

  it("確定した過去の日の観測は past-observed。取得より後の点があれば断る", () => {
    const s = seriesOfHours("hour.temp", [prev, today], WITH_PREV, { where: "47893", fetchedAt: "2026-12-07T09:00" });
    expect(dataUseOf([s], undefined, "2026-12-07T10:00")).toEqual({ use: "past-observed" });
    const early = seriesOfHours("hour.temp", [prev, today], WITH_PREV, { where: "47893", fetchedAt: "2026-12-05T12:00" });
    expect(dataUseOf([early], undefined, "2026-12-07T10:00")).toEqual({ why: expect.stringMatching(/取得の時刻.*より後/) });
  });

  it("recipe.rainCool に渡すと、14〜15時の雨と 13〜15時の下がり（−4.2℃）の重なりを見つける", () => {
    const rain = seriesOfHours("hour.rain", [today], DAY, { where: "47893" });
    const temp = seriesOfHours("hour.temp", [prev, today], WITH_PREV, { where: "47893" });
    const r = runRainCool(rain, temp, DAY);
    expect(r.state).toBe("match");
    expect(r.matches[0]).toMatchObject({ rain: { start: "2026-12-05T13:00", end: "2026-12-05T15:00" }, drop: { start: "2026-12-05T13:00", end: "2026-12-05T15:00", d: -4.2 } });
  });
});
