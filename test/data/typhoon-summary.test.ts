// 台風の期間のまとめ（shared/typhoon.ts の nearestOf・strongestZone・zoneName・nearestText、WPE M6 Phase 7 P3：移すだけ）。
// 移す前の 2 つの画面の式（月の概要の tyLine、台風の画面の見出し）をここに写して、乱数の日・時で同じ結果かを確かめる。
import { describe, expect, it } from "vitest";
import { formatNumber } from "../../shared/numbers";
import { nearestOf, nearestText, strongestZone, type TyphoonDay, zoneLevelOf, zoneName } from "../../shared/typhoon";

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const before = {
  /** src/ui/MonthReview.tsx の areaOf と tyLine の括弧の中。 */
  area: (ts: TyphoonDay[]) => (ts.some((t) => t.violent) ? "暴風域" : ts.some((t) => t.gale) ? "強風域" : null),
  monthNear: (ts: TyphoonDay[]) => {
    const near = ts.reduce((x, t) => (t.nearestKm < x.nearestKm ? t : x));
    return { near, text: `いちばん近く ${near.nearestKm.toFixed(0)}km${near.pressure ? `・${formatNumber(near.pressure, 0)}hPa` : ""}` };
  },
  /** src/ui/TyphoonSheet.tsx の見出し。 */
  sheet: (hours: { km: number; level: number; pressure: number | null }[]) => {
    const nearest = hours.length ? hours.reduce((a, b) => (b.km < a.km ? b : a)) : null;
    const maxLevel = hours.reduce((m, h) => Math.max(m, h.level), 0);
    return `${maxLevel === 2 ? "暴風域" : maxLevel === 1 ? "強風域" : "域の外"}${nearest ? `（いちばん近く ${nearest.km.toFixed(0)}km${nearest.pressure ? `・${formatNumber(nearest.pressure, 0)}hPa` : ""}）` : ""}`;
  },
};
const after = {
  sheet: (hours: { km: number; level: number; pressure: number | null }[]) => {
    const nearest = nearestOf(hours, (h) => h.km);
    const maxLevel = strongestZone(hours.map((h) => h.level));
    return `${zoneName(maxLevel) ?? "域の外"}${nearest ? `（${nearestText(nearest.km, nearest.pressure)}）` : ""}`;
  },
};

describe("台風の期間のまとめ", () => {
  it("域の段・いちばん強い段・名前、いちばん近づいたとき（同点は先）、その文", () => {
    expect([zoneLevelOf({ gale: true, violent: true }), zoneLevelOf({ gale: true, violent: false }), zoneLevelOf({ gale: false, violent: false })]).toEqual([2, 1, 0]);
    expect([strongestZone([]), strongestZone([0, 2, 1])]).toEqual([0, 2]);
    expect(nearestOf([{ k: 5, i: 0 }, { k: 3, i: 1 }, { k: 3, i: 2 }], (x) => x.k)).toEqual({ k: 3, i: 1 });
    expect(nearestText(120.4, 985)).toBe("いちばん近く 120km・985hPa");
    expect(nearestText(80, null)).toBe("いちばん近く 80km");
  });

  it("移すだけ：移す前の 2 つの画面の式と、乱数の 2000 通り（種 20261209。同点・気圧なし・域の外を混ぜる）で同じ結果", () => {
    const r = rng(20261209);
    const km = () => (r() < 0.3 ? Math.floor(r() * 5) * 50 : Math.round(r() * 600 * 10) / 10);
    const hpa = () => (r() < 0.2 ? null : 940 + Math.floor(r() * 70));
    for (let k = 0; k < 2000; k++) {
      const ts: TyphoonDay[] = Array.from({ length: 1 + Math.floor(r() * 5) }, (_, i) => {
        const violent = r() < 0.15;
        return { date: `2026-09-0${i + 1}`, storm: { id: "x", year: 2026, number: 10, name: "X" }, gale: violent || r() < 0.3, violent, nearestKm: km(), pressure: hpa() };
      });
      expect(zoneName(strongestZone(ts.map(zoneLevelOf)))).toBe(before.area(ts));
      const near = nearestOf(ts, (t) => t.nearestKm)!;
      expect({ near, text: nearestText(near.nearestKm, near.pressure) }).toEqual(before.monthNear(ts));
      expect(nearestOf(ts, (t) => t.nearestKm)).toBe(before.monthNear(ts).near);
      const hours = Array.from({ length: Math.floor(r() * 30) }, () => ({ km: km(), level: Math.floor(r() * 3), pressure: hpa() }));
      expect(after.sheet(hours)).toBe(before.sheet(hours));
    }
  });
});
