// 平均日射（10〜14時）の試験（12/6 外部審査「日射の日の指標」の反例、渡辺さん承認の品質の条件）。
import { describe, expect, it } from "vitest";
import { run } from "../../shared/wpe/op";
import { MIDDAY_HOURS, middayStamps, radiationMidday } from "../../shared/wpe/ops/radiation";
import type { Series, Val } from "../../shared/wpe/types";

const MJ = (v: number, over: Partial<Extract<Val, { v: number }>> = {}): Val => ({ v, unit: "MJ/㎡", q: "normal", src: "JMA", ...over });
/** 気象庁の1時間ごとの全天日射量の、1日の系列（1〜24時）。vals[h] が h 時（h−1〜h 時）の値。 */
const day = (date: string, vals: Record<number, Val>): Series => {
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const t = (h: number) => (h === 24 ? `${next}T00:00` : `${date}T${String(h).padStart(2, "0")}:00`);
  return {
    var: "hour.radiation",
    key: "radiation",
    unit: "MJ/㎡",
    grain: "1h",
    source: "jma.hourly",
    where: "47893",
    origin: "obs",
    frame: { from: `${date}T00:00`, to: `${next}T00:00` },
    points: Array.from({ length: 24 }, (_, i) => ({ t: t(i + 1), val: vals[i + 1] ?? MJ(i + 1 >= 8 && i + 1 <= 16 ? 1 : 0) })),
  };
};
const meanOf = (s: Series) => {
  const r = run(radiationMidday, s);
  return "finding" in r ? r.finding.claim.mean : r.short;
};

describe("平均日射（10〜14時）：定義と計算", () => {
  it("材料は時刻ラベル 11・12・13・14 時。平均 = (E11+E12+E13+E14)×10⁶ ÷ (4×3600) W/㎡（審査の例：1.2・2.4・2.4・2.4 で約 583）", () => {
    const s = day("2026-12-05", { 10: MJ(9), 11: MJ(1.2), 12: MJ(2.4), 13: MJ(2.4), 14: MJ(2.4), 15: MJ(9) });
    const r = run(radiationMidday, s);
    expect("finding" in r && r.finding.claim).toMatchObject({ sumMJ: 8.4, n: 4, from: "2026-12-05T10:00", to: "2026-12-05T14:00" });
    expect(meanOf(s)).toBeCloseTo(8.4e6 / 14_400, 9);
    // 結果は計算値のまま（丸めない：数と単位の正本 N0）
    expect(meanOf(s)).not.toBe(583);
  });

  it("南中が 12 時より早い日（11/3）・遅い日（2/11）でも、時計の 10〜14時という定義は変わらない", () => {
    expect(MIDDAY_HOURS).toEqual([11, 12, 13, 14]);
    expect(middayStamps({ from: "2026-11-03T00:00", to: "2026-11-04T00:00" })).toEqual(["2026-11-03T11:00", "2026-11-03T12:00", "2026-11-03T13:00", "2026-11-03T14:00"]);
    expect(middayStamps({ from: "2026-02-11T00:00", to: "2026-02-12T00:00" })?.[0]).toBe("2026-02-11T11:00");
  });

  it("0 は値（曇りの 0.0 も平均に入る）。窓の外だけの欠けなら計算できる", () => {
    expect(meanOf(day("2026-12-05", { 11: MJ(0), 12: MJ(0), 13: MJ(0), 14: MJ(0) }))).toBe(0);
    expect(meanOf(day("2026-12-05", { 9: { none: "absent" }, 18: { none: "pending" } }))).toBeCloseTo(1e6 / 3600, 9);
  });
});

describe("4区間がそろうことが条件（審査 ⑤）", () => {
  it("窓の中の欠測・未公表・資料不足・疑問値があれば出さない（足りない）。準正常は使う", () => {
    for (const v of [{ none: "absent" }, { none: "pending" }, MJ(1, { q: "insufficient" }), MJ(1, { doubt: true })] as Val[]) {
      expect(meanOf(day("2026-12-05", { 12: v })), JSON.stringify(v)).toMatchObject({ have: 3, need: 4 });
    }
    expect(meanOf(day("2026-12-05", { 12: MJ(1, { q: "partial" }) }))).toBeCloseTo(1e6 / 3600, 9);
  });

  it("4行あっても、別の日の値なら成立しない。同じ時刻の重なりは断る", () => {
    const other = { ...day("2026-12-05", {}), points: day("2026-12-06", {}).points.slice(9, 15) };
    expect(meanOf(other)).toMatchObject({ have: 0, need: 4 });
    const s = day("2026-12-05", {});
    const dup = { ...s, points: [...s.points.slice(0, 12), s.points[11], ...s.points.slice(12)] };
    expect(() => run(radiationMidday, dup)).toThrow(/古い順/);
  });

  it("系列の枠がちょうど1日でなければ出さない", () => {
    expect(meanOf({ ...day("2026-12-05", {}), frame: { from: "2026-12-05T06:00", to: "2026-12-06T06:00" } })).toMatchObject({ have: 0 });
    expect(meanOf({ ...day("2026-12-05", {}), frame: undefined })).toMatchObject({ have: 0 });
  });

  it("観測の系列に予報の出どころの値が1時間でも混ざれば、計算しない（取得元と違う出どころとして断る）", () => {
    expect(() => run(radiationMidday, day("2026-12-05", { 12: MJ(1, { src: "Open-Meteo" }) }))).toThrow(/出どころ/);
  });

  it("日射以外の系列は受けない", () => {
    expect(() => run(radiationMidday, { ...day("2026-12-05", {}), var: "hour.temp", unit: "℃" })).toThrow();
  });
});
