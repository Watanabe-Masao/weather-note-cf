// 節気の「昼の光の一瞬」（src/koyomi/sekkiLight.ts）：文の決まりと、文が言っていることを 4 地点の計算で確かめる（docs/koyomi.md 3e）。
import { existsSync } from "node:fs";
import { Body, Equator, Horizon, Observer, SearchAltitude, SearchHourAngle, SearchRiseSet } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import { SOLAR_TERMS, solarTermOn } from "../shared/solarTerms";
import { SEKKI_LIGHT } from "../src/koyomi/sekkiLight";
import { SEKKI_NOTES } from "../src/koyomi/sekkiNotes";

const DAYS = { 冬至: "2026-12-22", 大寒: "2027-01-20", 立春: "2027-02-04", 春分: "2027-03-21", 立夏: "2027-05-06", 小満: "2027-05-21", 夏至: "2027-06-21", 立秋: "2027-08-08", 秋分: "2027-09-23", 寒露: "2027-10-08", 立冬: "2027-11-08" } as const;
const PLACES = { 札幌: [43.06, 141.35], 東京: [35.68, 139.77], 高知: [33.57, 133.55], 那覇: [26.2, 127.7] } as const;

const eqOf = (t: Date, o: Observer): [number, number] => {
  const e = Equator(Body.Sun, t, o, true, true);
  return [e.ra, e.dec];
};

const sunOf = (ymd: string, [lat, lon]: readonly [number, number]) => {
  const o = new Observer(lat, lon, 0);
  const t = new Date(`${ymd}T00:00:00+09:00`);
  const rise = SearchRiseSet(Body.Sun, o, 1, t, 1)!.date.getTime();
  const set = SearchRiseSet(Body.Sun, o, -1, t, 1)!.date.getTime();
  const dusk = SearchAltitude(Body.Sun, o, -1, t, 1, -6)!.date.getTime();
  const alt = SearchHourAngle(Body.Sun, o, 0, t).hor.altitude;
  const az = Horizon(new Date(set), o, ...eqOf(new Date(set), o), "normal").azimuth;
  const min = (ms: number) => (ms - t.getTime()) / 60000;
  return { rise: min(rise), set: min(set), len: (set - rise) / 60000, glow: (dusk - set) / 60000, alt, az, shadow: 1 / Math.tan((alt * Math.PI) / 180) };
};

describe("節気の昼の光の一瞬：文の決まり", () => {
  it("24 の節気の全部にあり、光の扉が 10、水と空気の扉（place）が 14。14 には続きの話がある", () => {
    expect(new Set(Object.keys(SEKKI_LIGHT))).toEqual(new Set(SOLAR_TERMS.map((t) => t.ja)));
    const water = Object.keys(SEKKI_LIGHT).filter((k) => SEKKI_LIGHT[k].place);
    expect(water).toHaveLength(14);
    for (const k of water) expect(SEKKI_NOTES[k]?.length, k).toBeGreaterThan(0);
  });
  it("挿絵は 24 枚とも別の絵", () => {
    expect(new Set(Object.values(SEKKI_LIGHT).map((v) => v.art.file)).size).toBe(24);
  });
  it("扉の文は約 2 週間ずっと同じで、いつでも開けるので、「今日」「明日」と言わない", () => {
    for (const [k, v] of Object.entries(SEKKI_LIGHT)) expect([v.head, ...v.scene, ...v.find, v.turn].join(""), k).not.toMatch(/今日|明日|昨日/);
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

describe("水と空気の扉：文が言っていることの計算", () => {
  const altAt = (ymd: string, hour: number, [lat, lon]: readonly [number, number]) => {
    const o = new Observer(lat, lon, 0);
    // hour は太陽の時刻（南中が 12 時）
    return SearchHourAngle(Body.Sun, o, (hour + 12) % 24, new Date(`${ymd}T00:00:00+09:00`)).hor.altitude;
  };
  const NIJI = 42; // 虹は太陽と反対の方向から約 42 度。日がこれより高いと、地平線の上に出ない
  it.each(Object.entries(PLACES))("清明「真昼だったら、見つからなかったでしょう」・小雪「背中には、低い日」：%s", (_, ll) => {
    for (const d of ["2027-04-05", "2027-04-19"]) {
      expect(altAt(d, 12, ll), d).toBeGreaterThan(NIJI);
      expect(altAt(d, 16.5, ll), d).toBeLessThan(NIJI - 10);
      expect(altAt(d, 16.5, ll), d).toBeGreaterThan(5);
    }
    for (const d of ["2026-11-22", "2026-12-06"]) {
      expect(altAt(d, 14, ll), d).toBeLessThan(NIJI);
      expect(altAt(d, 14, ll), d).toBeGreaterThan(5);
    }
  });
  it("処暑「立春から、二百十日目」は、処暑の間にある", () => {
    const day = new Date(Date.parse("2027-02-04T00:00:00Z") + 209 * 86400000).toISOString().slice(0, 10);
    expect(day).toBe("2027-09-01");
    expect(solarTermOn("2027-08-23")?.ja).toBe("処暑");
    expect(solarTermOn("2027-09-08")?.ja).toBe("白露");
  });
});

describe("節気の昼の光の一瞬：文が言っていることの計算", () => {
  // 扉の文は次の節気の前の日まで出る。先のことを言う文は、最後の日でも成り立つことを見る（12/25 査読：小満の「ひと月あまり先」は、終わりごろには 22〜28 日だった）。
  it.each(Object.entries(PLACES))("節気の最後の日でも成り立つ：%s", (_, ll) => {
    const last = { 立夏: "2027-05-20", 小満: "2027-06-05", 寒露: "2027-10-23" } as const;
    const next = { 立夏: "小満", 小満: "芒種", 寒露: "霜降" } as const;
    for (const k of ["立夏", "小満", "寒露"] as const) {
      const after = new Date(Date.parse(`${last[k]}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
      expect(solarTermOn(after)?.ja, `${k}の次の日`).toBe(next[k]);
    }
    // 立夏「昼の長さは、もう立秋と同じくらい」＝立秋の日の長さに、もう届いている（丸めの 3 分まで）
    for (const d of [DAYS.立夏, last.立夏]) expect(sunOf(d, ll).len, d).toBeGreaterThan(sunOf(DAYS.立秋, ll).len - 3);
    // 小満「いちばん遅い夕方は、まだこの先に」＝最後の日より、夏至の日の入りの方が遅い
    expect(sunOf(DAYS.夏至, ll).set).toBeGreaterThan(sunOf(last.小満, ll).set + 1);
    // 寒露「日暮れは、これからも早く」＝最後の日より、立冬の日の入りの方が早い
    expect(sunOf(DAYS.立冬, ll).set).toBeLessThan(sunOf(last.寒露, ll).set - 5);
  });
  it("計算に使う日は、暦要項の節気の日", () => {
    for (const [k, d] of Object.entries(DAYS)) expect(solarTermOn(d)?.ja, `${k} ${d}`).toBe(k);
  });
  it.each(Object.entries(PLACES))("%s で成り立つ", (_, ll) => {
    const s = Object.fromEntries(Object.entries(DAYS).map(([k, d]) => [k, sunOf(d, ll)])) as Record<keyof typeof DAYS, ReturnType<typeof sunOf>>;
    // 冬至「一年でいちばん奥まで」・夏至「靴のまわりに、小さく」：真昼の日の高さが 8 つの両端
    expect(Math.min(...Object.values(s).map((x) => x.alt))).toBe(s.冬至.alt);
    expect(s.冬至.shadow / s.夏至.shadow).toBeGreaterThan(6);
    // 大寒「冬至のころ、灯りをともしていた時刻」に明るさが残り、「朝の窓は、暗いまま」
    expect(s.大寒.set - s.冬至.set).toBeGreaterThan(19);
    expect(Math.abs(s.大寒.rise - s.冬至.rise)).toBeLessThan(6);
    // 大寒「そちらが明るくなるのは、もう少しあと」＝立春には日の出が早くなっている
    expect(s.立春.rise).toBeLessThan(s.大寒.rise - 4);
    // 立春「冬至のころ、奥の壁にあった日」＝同じ窓から入る日の届く長さが、四分の一ほど縮む
    expect(1 - s.立春.shadow / s.冬至.shadow).toBeGreaterThan(0.2);
    expect(1 - s.立春.shadow / s.冬至.shadow).toBeLessThan(0.3);
    // 春分・秋分「道の、ちょうど先」＝どちらも真西（270 度）から 1.5 度の内。西を向いて、冬は左（南）、夏は右（北）
    for (const k of ["春分", "秋分"] as const) expect(Math.abs(s[k].az - 270), k).toBeLessThan(1.5);
    expect(s.冬至.az).toBeLessThan(250);
    expect(s.夏至.az).toBeGreaterThan(290);
    // 春分「右へ寄っていきます」、秋分「冬の屋根の方へ寄っていきます」
    expect(s.立夏.az).toBeGreaterThan(s.春分.az + 5);
    expect(s.寒露.az).toBeLessThan(s.秋分.az - 5);
    // 立夏「昼の長さは、もう立秋と同じくらい」「日の暮れるのも、少しずつ遅く」
    expect(s.小満.set).toBeGreaterThan(s.立夏.set + 5);
    expect(Math.abs(s.立夏.len - s.立秋.len)).toBeLessThan(3);
    // 小満「いちばん遅い夕方は、まだこの先に」＝夏至のころの方が、日の入りも薄明の終わりも遅い
    expect(s.夏至.set + s.夏至.glow).toBeGreaterThan(s.小満.set + s.小満.glow);
    expect(s.小満.glow).toBeGreaterThan(s.春分.glow + 2);
    expect(s.夏至.glow).toBeGreaterThan(s.小満.glow);
    // 寒露「夏には、この時刻でもまだ明るかった」＝寒露の薄明の終わりには、立秋の日はまだ沈んでいない
    expect(s.寒露.set + s.寒露.glow).toBeLessThan(s.立秋.set);
    // 寒露「日暮れは、これからも早く」
    expect(s.立冬.set).toBeLessThan(s.寒露.set - 20);
    expect(s.秋分.set - s.寒露.set).toBeGreaterThan(15);
    expect(s.秋分.set - s.寒露.set).toBeLessThan(28);
    expect(s.寒露.glow).toBeLessThan(s.夏至.glow - 3);
    // 立冬「日が、立春と同じ畳の途中まで」＝届く長さの違いが 2% より小さい
    expect(Math.abs(s.立冬.shadow / s.立春.shadow - 1)).toBeLessThan(0.02);
    expect(Math.abs(s.立冬.alt - s.立春.alt)).toBeLessThan(0.5);
  });
});
