// 終わりから続いた日の数（shared/wpe/ops/streak.ts、agg.streak@1）と、その意味（ledger の streak.dryDays・streak.rainDays）の試験。
// 2026-12-18 ウィジェットに要る型の 1 つ目「前の雨からの日数・続いた日数」。契約の 3 つの場合（そろった・欠けがある・足りない）と、
// 欠けの置き場所（終わりの日・途中・系列の頭まで）、境目ちょうど、打ち切り、資料不足、公開の入口を確かめる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { TH } from "../../shared/weatherThresholds";
import { meaningOf } from "../../shared/wpe/ledger";
import { run } from "../../shared/wpe/op";
import { aggStreak } from "../../shared/wpe/ops/streak";
import { type AggDay, aggregateOf } from "../../shared/wpe/public";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Shortage } from "../../shared/wpe/types";

const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };
const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const D = dates("2026-11-01", 10); // 11/1〜11/10。11/10 が終わりの日
const FRAME = { from: "2026-11-01", to: "2026-11-11" };
/** 日ごとの雨（null は行が無い日：行 null で渡す）と、行の上書き。 */
const days = (rain: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  D.map((d, i) => ({ date: d, row: rain[i] == null ? null : row(d, { rain: rain[i]!, ...o(d) }), fixed: true, fetchedAt: FETCHED }));
const series = (ds: AggDay[]) => seriesOfDayRows("day.rain", ds.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: "2026-12-07T09:00" })), FRAME).series;
const dry = (rain: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => runA(aggStreak, series(days(rain, o)), { atLeast: TH.rainDay.value, meets: 0 });
const wet = (rain: (number | null)[]) => runA(aggStreak, series(days(rain)), { atLeast: TH.rainDay.value, meets: 1 });

describe("雨のない日が続いた日数（agg.streak@1、meets 0）", () => {
  it("そろっていれば確定：最後に雨が降った日（edge）の次から終わりの日まで。n と most が同じで、下限・上限の印は無い", () => {
    const f = dry([0, 5, 0, 0, 3, 0, 0, 0, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 5, most: 5, edge: "2026-11-05", unknownDays: 0, expected: 10, used: 10 });
    expect([f.lower, f.upper]).toEqual([undefined, undefined]);
  });
  it("途中に欠測があれば範囲：確かな日は欠測の手前まで（下限）、欠測も雨なしだったかもしれないので edge までが上限", () => {
    const f = dry([0, 5, 0, 0, 3, 0, 0, null, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 2, most: 5, edge: "2026-11-05", unknownDays: 1, expected: 10, used: 9 });
    expect([f.lower, f.upper]).toEqual([["n"], ["most"]]);
  });
  it("終わりの日が欠測なら下限 0（「続いていない」ではない）。上限は edge まで", () => {
    const f = dry([0, 0, 0, 2, 0, 0, 0, 0, 0, null]).finding!;
    expect(f.claim).toMatchObject({ n: 0, most: 6, edge: "2026-11-04", unknownDays: 1 });
    expect(f.lower).toEqual(["n"]);
  });
  it("系列に雨の日が 1 日も無ければ、頭より前も続いていたかもしれない：下限だけで、most と edge を持たない", () => {
    const f = dry([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 10, unknownDays: 0, expected: 10, used: 10 });
    expect([f.lower, f.upper]).toEqual([["n"], undefined]);
  });
  it("終わりの日が雨なら 0 の確定（雨のない日は続いていない、と言ってよい）", () => {
    const f = dry([0, 0, 0, 0, 0, 0, 0, 0, 0, 4]).finding!;
    expect(f.claim).toMatchObject({ n: 0, most: 0, edge: "2026-11-10", unknownDays: 0 });
    expect(f.lower).toBeUndefined();
  });
  it("境目ちょうど（1.0 mm）は雨の日（気象庁の「以上」）。0.5 mm は雨のない日", () => {
    expect(dry([0, 0, 0, 0, 0, 0, 0, 1, 0.5, 0]).finding!.claim).toMatchObject({ n: 2, most: 2, edge: "2026-11-08" });
  });
  it("資料不足の日・打ち切りの値は分からない日（雨だったと決めない、雨なしとも決めない）", () => {
    const ins = dry([0, 3, 0, 0, 0, 0, 0, 0, 0, 0], (d) => (d === "2026-11-07" ? { quality: { rain: "insufficient" } } : {})).finding!;
    expect(ins.claim).toMatchObject({ n: 3, most: 8, edge: "2026-11-02", unknownDays: 1 });
  });
  it("使える日が 1 日も無ければ足りない（出さない）", () => {
    expect(dry([null, null, null, null, null, null, null, null, null, null]).short).toMatchObject({ have: 0, need: 1 });
  });
});

describe("雨の日が続いた日数（meets 1）", () => {
  it("同じ数え方で、反対の状態（雨のない日）が edge になる", () => {
    expect(wet([0, 0, 0, 0, 0, 0, 0, 2, 1, 8]).finding!.claim).toEqual({ n: 3, most: 3, edge: "2026-11-07", unknownDays: 0, expected: 10, used: 10 });
    expect(wet([0, 0, 0, 0, 0, 0, 2, null, 1, 8]).finding!.claim).toMatchObject({ n: 2, most: 4, edge: "2026-11-06", unknownDays: 1 });
  });
  it("meets は 0 か 1 だけ（ほかは断る）", () => {
    expect(() => runA(aggStreak, series(days([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), { meets: 2 })).toThrow(/meets は 1 以下/);
    expect(() => runA(aggStreak, series(days([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), { meets: 0.5 })).toThrow(/meets は整数/);
  });
});

describe("意味の台帳と公開の入口（aggregateOf）", () => {
  it("streak.dryDays・streak.rainDays は雨の日の閾値（rainDay）を参照し、数える状態だけが違う", () => {
    expect([meaningOf("streak.dryDays")?.params, meaningOf("streak.rainDays")?.params]).toEqual([
      { atLeast: TH.rainDay.value, meets: 0 },
      { atLeast: TH.rainDay.value, meets: 1 },
    ]);
  });
  it("入口から呼んでも、演算を直に呼んだのと同じ答え（使った日・外した日も返す）", () => {
    const ds = days([0, 5, 0, 0, 3, 0, 0, null, 0, 0]);
    const out = aggregateOf("streak.dryDays", "47893", ds, FRAME);
    expect(out.answer.ok).toBe(true);
    const f = out.result && "finding" in out.result ? out.result.finding : undefined;
    expect(f?.claim).toEqual({ n: 2, most: 5, edge: "2026-11-05", unknownDays: 1, expected: 10, used: 9 });
    expect(out.adoption?.excluded).toEqual([{ date: "2026-11-08", why: "行が無い" }]);
  });
  it("間の日を渡さない（選んだ日々）なら断る：抜けた日が黙って「続いた」に入らない", () => {
    const ds = days([0, 5, 0, 0, 3, 0, 0, 0, 0, 0]).filter((d) => d.date !== "2026-11-08");
    expect(() => aggregateOf("streak.dryDays", "47893", ds, FRAME)).toThrow(/日が続いていない（2026-11-07 の次が 2026-11-09）/);
  });
});
