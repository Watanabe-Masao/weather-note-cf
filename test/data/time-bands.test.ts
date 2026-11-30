// 一日の中の区切りの正本（shared/timeBands.ts、2026-11-30）：時刻基準と太陽基準、どちらも一日を覆う組は覆う。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayParts } from "../../shared/dayParts";
import { BAND_SETS, CLOCK_6H, CLOCK_HALF, JMA_MAX, JMA_MIN, oneBasis, SUN_DAY, sunDaytime } from "../../shared/timeBands";

const KOCHI = "47893";
const hm = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, "0")}`;

describe("覆う組は、その日の 0〜24時をすき間・重なりなく覆う", () => {
  it("一年じゅう毎日（高知と、北の稚内・南の石垣島の座標）", () => {
    const places = [KOCHI, { lat: 45.4, lon: 141.7 }, { lat: 24.3, lon: 124.2 }];
    for (const set of BAND_SETS.filter((s) => s.covers))
      for (const where of places)
        for (let d = "2026-01-01"; d <= "2026-12-31"; d = addDays(d, 1)) {
          const b = set.bands(d, where);
          expect(b[0].from, `${set.id} ${d}`).toBe(0);
          expect(b.at(-1)!.to, `${set.id} ${d}`).toBe(1440);
          for (let i = 1; i < b.length; i++) expect(b[i].from, `${set.id} ${d} ${b[i].id}`).toBe(b[i - 1].to);
          for (const x of b) expect(x.to, `${set.id} ${d} ${x.id}`).toBeGreaterThan(x.from);
        }
  });
});

describe("時刻基準", () => {
  it("午前・午後は 0〜12時と 12〜24時（11/30 決定）", () => {
    expect(CLOCK_HALF.bands("2026-11-30", KOCHI).map((b) => [b.label, b.from / 60, b.to / 60])).toEqual([
      ["午前", 0, 12],
      ["午後", 12, 24],
    ]);
  });
  it("6時間ごとは気象庁の降水確率と同じ区切り。名前は「0〜6時」", () => {
    expect(CLOCK_6H.bands("2026-11-30", KOCHI).map((b) => b.label)).toEqual(["0〜6時", "6〜12時", "12〜18時", "18〜24時"]);
  });
  it("気象庁の気温の範囲は時刻で名前を書く（「日中」「朝」と呼ばない）", () => {
    expect(JMA_MAX.bands("2026-11-30", KOCHI)[0]).toMatchObject({ label: "最高（9〜18時）", from: 540, to: 1080 });
    expect(JMA_MIN.bands("2026-11-30", KOCHI)[0]).toMatchObject({ label: "最低（0〜9時）", from: 0, to: 540 });
    for (const s of BAND_SETS.filter((x) => x.basis === "clock")) for (const b of s.bands("2026-11-30", KOCHI)) expect(b.label).not.toMatch(/日中|朝|昼|夕|夜/);
  });
});

describe("太陽基準", () => {
  it("高知 11/30：夜中（前の晩から）・明け方・朝・昼前・昼過ぎ・夕方・夜・夜中（見本と同じ時刻）", () => {
    expect(SUN_DAY.bands("2026-11-30", KOCHI).map((b) => `${b.label} ${hm(b.from)}〜${hm(b.to)}`)).toEqual([
      "夜中（前の晩から） 0:00〜5:23",
      "明け方 5:23〜6:24",
      "朝 6:24〜8:36",
      "昼前 8:36〜11:54",
      "昼過ぎ 11:54〜15:12",
      "夕方 15:12〜17:25",
      "夜 17:25〜20:25",
      "夜中 20:25〜24:00",
    ]);
  });
  it("朝〜夜の境目は dayParts と同じ（名前だけ 日中→昼前、昼→昼過ぎ）", () => {
    for (const d of ["2026-03-20", "2026-06-21", "2026-12-21"]) {
      const sun = SUN_DAY.bands(d, KOCHI);
      for (const p of dayParts(d, KOCHI)) expect(sun.find((b) => b.id === p.id), `${d} ${p.id}`).toMatchObject({ from: p.from, to: p.to });
    }
  });
  it("日中は昼前＋昼過ぎ＋夕方（日が出ている時間のまとまり）", () => {
    const sun = SUN_DAY.bands("2026-11-30", KOCHI);
    expect(sunDaytime("2026-11-30", KOCHI)).toMatchObject({ label: "日中", basis: "sun", from: sun[3].from, to: sun[5].to });
  });
});

describe("混ぜない", () => {
  it("同じ基準なら通り、時刻基準と太陽基準を混ぜると投げる", () => {
    const sun = SUN_DAY.bands("2026-11-30", KOCHI);
    const half = CLOCK_HALF.bands("2026-11-30", KOCHI);
    expect(oneBasis(...sun)).toBe("sun");
    expect(oneBasis(...half, ...CLOCK_6H.bands("2026-11-30", KOCHI))).toBe("clock");
    expect(() => oneBasis(half[0], sun[3])).toThrow(/混ぜない/);
  });
});
