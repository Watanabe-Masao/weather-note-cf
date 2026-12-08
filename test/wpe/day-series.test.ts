// 日の値の系列（shared/wpe/series.ts の seriesOfDayRows、WPE M6 Phase 7 P0b、集計の契約 設計 第3版 2-2・設計審査 M6-P7D-15）：
// 出どころ・期間・地点・取得の時刻を、実際の行と日ごとの事実から付ける。入口（gate.ts の dataUseOf）にそのまま通せる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { dataUseOf } from "../../shared/wpe/gate";
import { type DayRow, seriesOfDayRows } from "../../shared/wpe/series";

const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 15, ...o });
const day = (date: string, o: Partial<DayRow> = {}): DayRow => ({ date, row: row(date), fixed: true, fetchedAt: "2026-12-07T09:00", ...o });
const NOW = "2026-12-07T10:00";

describe("日の値の系列（P0b）", () => {
  it("確定した観測の日：出どころ（観測）・取得の契約・期間・地点・取得の時刻が付き、入口は過去の観測として通す", () => {
    const { series, facts } = seriesOfDayRows("day.max", [day("2026-12-01"), day("2026-12-02")], { from: "2026-12-01", to: "2026-12-03" }, { where: "47893" });
    expect(series).toMatchObject({ var: "day.max", origin: "obs", source: "jma.daily", where: "47893", frame: { from: "2026-12-01T00:00", to: "2026-12-03T00:00" }, asOf: { cutoff: "2026-12-07T09:00" } });
    expect(series.points.map((p) => p.t)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(facts).toEqual({ fixed: ["2026-12-01", "2026-12-02"], provisional: [], excluded: [] });
    expect(dataUseOf([series], undefined, NOW)).toEqual({ use: "past-observed" });
  });

  it("確定前の観測の日は使い、どの日かを返す。行の無い日は欠測", () => {
    const { series, facts } = seriesOfDayRows("day.max", [day("2026-12-01"), day("2026-12-03", { fixed: false })], { from: "2026-12-01", to: "2026-12-04" });
    expect(series.points.map((p) => p.val)).toEqual([expect.objectContaining({ v: 15 }), { none: "absent" }, expect.objectContaining({ v: 15 })]);
    expect(facts).toEqual({ fixed: ["2026-12-01"], provisional: ["2026-12-03"], excluded: [{ date: "2026-12-02", why: "行が無い" }] });
    expect(series.origin).toBe("obs");
  });

  it("予報の行は使わない（まだ）。観測と予報を混ぜた系列にしない（入口が断る混ざりを作らない）", () => {
    const { series, facts } = seriesOfDayRows("day.max", [day("2026-12-01"), day("2026-12-02", { row: row("2026-12-02", { type: "forecast", provider: "Open-Meteo", max: 30 }) })], { from: "2026-12-01", to: "2026-12-03" });
    expect(series.points[1].val).toEqual({ none: "pending" });
    expect(series.origin).toBe("obs");
    expect(facts.excluded).toEqual([{ date: "2026-12-02", why: "予報の行" }]);
  });

  it("取得の時刻が分からない日・取得の時刻より後に始まる日は、その日の値を使わない（その日の事実で確かめる）", () => {
    const { series, facts } = seriesOfDayRows("day.max", [day("2026-12-01", { fetchedAt: undefined }), day("2026-12-08"), day("2026-12-02")], { from: "2026-12-01", to: "2026-12-03" });
    expect(series.points.map((p) => p.val)).toEqual([{ none: "undetermined" }, expect.objectContaining({ v: 15 })]);
    expect(facts.excluded).toEqual([{ date: "2026-12-01", why: "取得の時刻が分からない" }]);
    const late = seriesOfDayRows("day.max", [day("2026-12-06", { fetchedAt: "2026-12-05T23:00" })], { from: "2026-12-06", to: "2026-12-07" });
    expect(late.facts.excluded).toEqual([{ date: "2026-12-06", why: "その日が取得の時刻より後に始まる" }]);
  });

  it("出どころの分からない系列（行がどれも使えない）は、入口が断る", () => {
    const { series } = seriesOfDayRows("day.max", [], { from: "2026-12-01", to: "2026-12-02" });
    expect(series.origin).toBeUndefined();
    expect(dataUseOf([series], undefined, NOW)).toMatchObject({ why: expect.stringContaining("出どころ") });
  });

  it("日の変数でない・期間が日付でない・同じ日が 2 つは投げる（呼ぶ側の誤り）", () => {
    expect(() => seriesOfDayRows("hour.temp", [], { from: "2026-12-01", to: "2026-12-02" })).toThrow(/日の変数ではない/);
    expect(() => seriesOfDayRows("day.max", [], { from: "2026-12-02", to: "2026-12-01" })).toThrow(/日付でない/);
    expect(() => seriesOfDayRows("day.max", [day("2026-12-01"), day("2026-12-01")], { from: "2026-12-01", to: "2026-12-02" })).toThrow(/同じ日/);
  });
});
