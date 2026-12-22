// 節気の「昼の光の一瞬」（src/koyomi/sekkiLight.ts）：文の決まりと、文が言っていることを 4 地点の計算で確かめる（docs/koyomi.md 3e）。
import { existsSync } from "node:fs";
import { Body, Observer, SearchAltitude, SearchHourAngle, SearchRiseSet } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import { SOLAR_TERMS, solarTermOn } from "../shared/solarTerms";
import { SEKKI_LIGHT } from "../src/koyomi/sekkiLight";
import { SEKKI_NOTES } from "../src/koyomi/sekkiNotes";

const DAYS = { 冬至: "2026-12-22", 大寒: "2027-01-20", 立春: "2027-02-04", 春分: "2027-03-21", 立夏: "2027-05-06", 小満: "2027-05-21", 夏至: "2027-06-21", 立秋: "2027-08-08", 秋分: "2027-09-23", 寒露: "2027-10-08", 立冬: "2027-11-08" } as const;
const PLACES = { 札幌: [43.06, 141.35], 東京: [35.68, 139.77], 高知: [33.57, 133.55], 那覇: [26.2, 127.7] } as const;

const sunOf = (ymd: string, [lat, lon]: readonly [number, number]) => {
  const o = new Observer(lat, lon, 0);
  const t = new Date(`${ymd}T00:00:00+09:00`);
  const rise = SearchRiseSet(Body.Sun, o, 1, t, 1)!.date.getTime();
  const set = SearchRiseSet(Body.Sun, o, -1, t, 1)!.date.getTime();
  const dusk = SearchAltitude(Body.Sun, o, -1, t, 1, -6)!.date.getTime();
  const alt = SearchHourAngle(Body.Sun, o, 0, t).hor.altitude;
  const min = (ms: number) => (ms - t.getTime()) / 60000;
  return { rise: min(rise), set: min(set), len: (set - rise) / 60000, glow: (dusk - set) / 60000, alt, shadow: 1 / Math.tan((alt * Math.PI) / 180) };
};

describe("節気の昼の光の一瞬：文の決まり", () => {
  it("話の無かった 8 つにあり、sekkiNotes と合わせて 24 そろう", () => {
    expect(Object.keys(SEKKI_LIGHT)).toHaveLength(8);
    const all = [...Object.keys(SEKKI_LIGHT), ...Object.keys(SEKKI_NOTES)];
    expect(new Set(all)).toEqual(new Set(SOLAR_TERMS.map((t) => t.ja)));
    expect(all).toHaveLength(24);
  });
  it("見出しは句点なし、情景 2 行・発見 2 行まで、文は「。」で終わり、℃ や正誤の言葉を書かない。挿絵がある", () => {
    for (const [k, v] of Object.entries(SEKKI_LIGHT)) {
      expect(v.head, k).not.toMatch(/。/);
      expect(v.scene, k).toHaveLength(2);
      expect(v.find.length, k).toBeLessThanOrEqual(2);
      const lines = [...v.scene, ...v.find, v.turn];
      for (const t of lines) expect(t, k).toMatch(/。$/);
      expect([v.head, ...lines].join(""), k).not.toMatch(/℃|食い違|必ず|絶対|誤り|間違/);
      expect(existsSync(new URL(`../src/koyomi/art/${v.art.file}.webp`, import.meta.url)), k).toBe(true);
    }
  });
});

describe("節気の昼の光の一瞬：文が言っていることの計算", () => {
  it("計算に使う日は、暦要項の節気の日", () => {
    for (const [k, d] of Object.entries(DAYS)) expect(solarTermOn(d)?.ja, `${k} ${d}`).toBe(k);
  });
  it.each(Object.entries(PLACES))("%s で成り立つ", (_, ll) => {
    const s = Object.fromEntries(Object.entries(DAYS).map(([k, d]) => [k, sunOf(d, ll)])) as Record<keyof typeof DAYS, ReturnType<typeof sunOf>>;
    // 冬至「夏よりずっと長い影」・夏至「いちばん短い影」
    expect(s.冬至.shadow / s.夏至.shadow).toBeGreaterThan(6);
    // 大寒「延びた昼は、夕方の側に寄っています」「日の出の時刻は、まだ大きく変わっていません」
    expect(s.大寒.set - s.冬至.set).toBeGreaterThan(19);
    expect(Math.abs(s.大寒.rise - s.冬至.rise)).toBeLessThan(6);
    // 大寒「夕方にふえた明るさが、朝にも届くころ」＝立春には日の出が早くなっている
    expect(s.立春.rise).toBeLessThan(s.大寒.rise - 4);
    // 立春「四分の一ほど短く」
    expect(1 - s.立春.shadow / s.冬至.shadow).toBeGreaterThan(0.2);
    expect(1 - s.立春.shadow / s.冬至.shadow).toBeLessThan(0.3);
    // 立夏「立秋と、ほぼ同じ」昼の長さ
    expect(Math.abs(s.立夏.len - s.立秋.len)).toBeLessThan(3);
    // 小満「空に明るさが残る時間も、夏至に向かって長く」
    expect(s.小満.glow).toBeGreaterThan(s.春分.glow + 2);
    expect(s.夏至.glow).toBeGreaterThan(s.小満.glow);
    // 寒露「日の入りは二十分ほど早く」「残る時間も、夏より短く」
    expect(s.秋分.set - s.寒露.set).toBeGreaterThan(15);
    expect(s.秋分.set - s.寒露.set).toBeLessThan(28);
    expect(s.寒露.glow).toBeLessThan(s.夏至.glow - 3);
    // 立冬「真昼の日の高さは、立春のころと、ほぼ同じ」
    expect(Math.abs(s.立冬.alt - s.立春.alt)).toBeLessThan(0.5);
  });
});
