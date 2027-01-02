// 二至二分・四立のほかの 16 節気の「今日の問い」（src/koyomi/koyomiAsk.ts、2027-01-02 渡辺さん、札で「入口と問いを整える」）。
// 光の問い 6 つは、答えの文が言うことを全地点 × 3 年で数え直す。水と空気の 9 つは言葉だけで、太陽を動かさない。
import { describe, expect, it } from "vitest";
import list from "../shared/stations.json";
import { addDays } from "../shared/dates";
import { latLonOf } from "../shared/dayParts";
import { solarAltitude, solarTimes } from "../shared/sunTimes";
import { doorAskNote, koyomiAskOf, sekkiAskOf } from "../src/koyomi/koyomiAsk";
import { termsOfYear } from "../src/koyomi/koyomiNow";

const YEARS = [2025, 2026, 2027];
const T = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!.date;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const ids = (list as { blockNo: string }[]).map((s) => s.blockNo);
const sun = (d: string, id: string) => {
  const { lat, lon } = latLonOf(id);
  return solarTimes(d, lat, lon);
};
/** 日の入りのあと、太陽の中心が −6° まで下がる時刻を 1 分ずつ探す（アプリの dayEdges とは別の数え方）。 */
const dusk = (d: string, id: string) => {
  const { lat, lon } = latLonOf(id);
  let m = sun(d, id).set;
  while (solarAltitude(d, m, lat, lon) > -6) m += 0.25;
  return m;
};
const WORDS = ["小寒", "雨水", "清明", "穀雨", "大暑", "処暑", "白露", "霜降", "小雪"];

describe("16 の節気の今日の問い", () => {
  it("24 の節気の問いは全部ちがい、節気の日から次の節気の前の日まで替わらない。「今日」と言わない", () => {
    const qs = termsOfYear(2026)!.map((t) => sekkiAskOf(t.date, "47893")!.q);
    expect(new Set(qs).size).toBe(24);
    const all = [...termsOfYear(2026)!, ...termsOfYear(2027)!];
    for (let i = 0; i < 24; i++) {
      const a = koyomiAskOf(all[i].date, "47893", "高知");
      expect(koyomiAskOf(addDays(all[i + 1].date, -1), "47893", "高知"), all[i].ja).toEqual(a);
      expect(a.q + a.a, all[i].ja).not.toContain("今日");
    }
  });

  it("全地点 × 3 年：光の問いの答えが成り立つ", { timeout: 120_000 }, () => {
    for (const id of ids)
      for (const y of YEARS) {
        const w = `${id} ${y}`;
        const ask = (ja: string) => sekkiAskOf(T(y, ja), id)!;
        // 大寒：夕方は 15 分より多く遅くなり、朝の動き（早い・遅いのどちらでも）はその三分の一より小さい
        const [t, k] = [sun(T(y - 1, "冬至"), id), sun(T(y, "大寒"), id)];
        expect(k.set - t.set, w).toBeGreaterThan(15);
        expect(Math.abs(k.rise - t.rise), w).toBeLessThan((k.set - t.set) / 3);
        expect(ask("大寒").a).toContain(`日の入りは ${Math.round(k.set) - Math.round(t.set)} 分ほど遅く`);
        expect(ask("大寒").date).toBe(T(y - 1, "冬至"));
        // 小満：市民薄明の長さ。春分より長い
        const long = (ja: string) => dusk(T(y, ja), id) - sun(T(y, ja), id).set;
        const n = Number(ask("小満").a.match(/(\d+) 分ほど/)![1]);
        expect(Math.abs(n - long("小満")), w).toBeLessThan(1.3);
        expect(long("小満") - long("春分"), w).toBeGreaterThan(1.5);
        // 芒種・小暑・大雪：いちばん早い朝・遅い夕方・早い夕方の日が、至点の前・あと・前にある
        for (const [ja, sol, edge, sign] of [["芒種", "夏至", "rise", 1], ["小暑", "夏至", "set", -1], ["大雪", "冬至", "set", 1]] as const) {
          const a = ask(ja);
          const s = T(y, sol);
          expect(sign > 0 ? a.date! < s : a.date! > s, `${w} ${ja}`).toBe(true);
          expect(a.a).toContain(`いいえ。${md(a.date!)} ごろ、${sol}${sign > 0 ? "より前" : "のあと"}です。`);
          const v = sun(a.date!, id)[edge];
          for (let i = -60; i <= 60; i++) {
            const o = sun(addDays(s, i), id)[edge];
            if (sign > 0) expect(o, `${w} ${ja} ${i}`).toBeGreaterThanOrEqual(v);
            else expect(o, `${w} ${ja} ${i}`).toBeLessThanOrEqual(v);
          }
        }
        // 寒露：秋分からの半月で早まった分
        const early = sun(T(y, "秋分"), id).set - sun(T(y, "寒露"), id).set;
        expect(early, w).toBeGreaterThan(10);
        expect(ask("寒露").a).toContain(`${Math.round(sun(T(y, "秋分"), id).set) - Math.round(sun(T(y, "寒露"), id).set)} 分ほど`);
      }
  });

  it("水と空気の 9 つは言葉だけ：日付・数を持たず、扉では「輪で確かめられる」と言わない", () => {
    for (const ja of WORDS) {
      const a = sekkiAskOf(T(2027, ja), "47893")!;
      expect(a, ja).toMatchObject({ kind: "sekki", basis: "words" });
      expect(a.date, ja).toBeUndefined();
      expect(doorAskNote(a, ja, "高知", true), ja).not.toMatch(/輪|高知/);
    }
  });
});
