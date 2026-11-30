// 一日の中の区切りの正本（shared/timeBands.ts、2026-11-30）：時刻基準と太陽基準、どちらも一日を覆う組は覆う。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayParts } from "../../shared/dayParts";
import { altitudeCrossing, stationLatLon } from "../../shared/sunTimes";
import { BAND_SETS, CLOCK_6H, CLOCK_DAY, CLOCK_HALF, hoursOf, JMA_MAX, JMA_MIN, JMA_SAIBUN, oneBasis, SUN_DAY, sunDaytime } from "../../shared/timeBands";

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
    for (const s of BAND_SETS.filter((x) => x.basis === "clock" && !x.source)) for (const b of s.bands("2026-11-30", KOCHI)) expect(b.label).not.toMatch(/日中|朝|昼|夕|夜|宵|明け/);
  });
});

describe("太陽基準", () => {
  it("高知 11/30：夜（前の晩から）・明け方・朝・昼前・昼過ぎ・夕方・宵・夜", () => {
    expect(SUN_DAY.bands("2026-11-30", KOCHI).map((b) => `${b.label} ${hm(b.from)}〜${hm(b.to)}`)).toEqual([
      "夜（前の晩から） 0:00〜5:23",
      "明け方 5:23〜6:24",
      "朝 6:24〜8:36",
      "昼前 8:36〜11:54",
      "昼過ぎ 11:54〜15:12",
      "夕方 15:12〜17:25",
      "宵 17:25〜18:26",
      "夜 18:26〜24:00",
    ]);
  });
  it("境目は広く知られた定義どおり：明け方は天文薄明（−18°）から、朝は市民薄明（−6°）から、宵は市民薄明の終わりから天文薄明の終わりまで", () => {
    const { lat, lon } = stationLatLon(KOCHI)!;
    for (const d of ["2026-03-20", "2026-06-21", "2026-12-21"]) {
      const b = Object.fromEntries(SUN_DAY.bands(d, KOCHI).map((x) => [x.id, x]));
      expect(b.predawn.from, d).toBeCloseTo(altitudeCrossing(d, -18, true, lat, lon)!, 6);
      expect(b.morning.from, d).toBeCloseTo(altitudeCrossing(d, -6, true, lat, lon)!, 6);
      expect(b.dusk.from, d).toBeCloseTo(altitudeCrossing(d, -6, false, lat, lon)!, 6);
      expect(b.darkNight.from, d).toBeCloseTo(altitudeCrossing(d, -18, false, lat, lon)!, 6);
    }
  });
  it("夜が長い：冬は夜（天文薄明の終わり〜始まり）が長く、夏は短い", () => {
    const nightLen = (d: string) => {
      const b = SUN_DAY.bands(d, KOCHI);
      return b[0].to - b[0].from + (b[7].to - b[7].from);
    };
    expect(nightLen("2026-12-21") / 60).toBeGreaterThan(10.5);
    expect(nightLen("2026-06-21") / 60).toBeLessThan(6.5);
  });
  it("朝〜夕方の境目は dayParts と同じ（名前だけ 日中→昼前、昼→昼過ぎ）", () => {
    for (const d of ["2026-03-20", "2026-06-21", "2026-12-21"]) {
      const sun = SUN_DAY.bands(d, KOCHI);
      for (const p of dayParts(d, KOCHI).filter((x) => x.id !== "night")) expect(sun.find((b) => b.id === p.id), `${d} ${p.id}`).toMatchObject({ from: p.from, to: p.to });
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

describe("1時間の値の入れ方（hoursOf）", () => {
  it("どの組でも 1〜24時がちょうど1回ずつ入る（区切りの合計＝一日の合計）", () => {
    for (const set of BAND_SETS.filter((s) => s.covers))
      for (const d of ["2026-03-20", "2026-06-21", "2026-11-30", "2026-12-21"]) {
        const hours = set.bands(d, KOCHI).flatMap((b) => hoursOf(b));
        expect(hours.sort((a, b) => a - b), `${set.id} ${d}`).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
      }
  });
  it("24時の値（23〜24時の雨・24時ちょうどの気温）は、その日の最後の区切りに入る（気象庁の日界は24時）", () => {
    expect(hoursOf(SUN_DAY.bands("2026-11-30", KOCHI).at(-1)!)).toContain(24);
    expect(hoursOf(CLOCK_HALF.bands("2026-11-30", KOCHI)[1])).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
    expect(hoursOf(CLOCK_DAY.bands("2026-11-30", KOCHI)[0])).toContain(24);
  });
  it("始まりちょうどは含めず、終わりちょうどは含める：12時の値は午前（気象庁の午前中 0〜12時）", () => {
    expect(hoursOf(CLOCK_HALF.bands("2026-11-30", KOCHI)[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("気象庁の時間細分（外部の定義、2026-11-30 に原文を確認）", () => {
  it("未明 0〜3時 … 夜遅く 21〜24時。出どころは気象庁と印がある", () => {
    expect(JMA_SAIBUN.source).toBe("jma");
    expect(JMA_SAIBUN.bands("2026-11-30", KOCHI).map((b) => `${b.label} ${b.from / 60}〜${b.to / 60}`)).toEqual([
      "未明 0〜3",
      "明け方 3〜6",
      "朝 6〜9",
      "昼前 9〜12",
      "昼過ぎ 12〜15",
      "夕方 15〜18",
      "夜のはじめ頃 18〜21",
      "夜遅く 21〜24",
    ]);
  });
});

// 定義書（docs/time-bands.md）の3章の表は、ここから作る。TIME_BANDS_WRITE=1 で書き直す。
const DOC = "docs/time-bands.md";
const START = "<!-- 生成：ここから（手で直さない） -->";
const END = "<!-- 生成：ここまで -->";
function generated(): string {
  const d = "2026-11-30";
  const rows = BAND_SETS.map((s) => {
    const kind = s.basis === "clock" ? (s.source === "jma" ? "時刻基準（気象庁の定義）" : "時刻基準") : "太陽基準";
    const bands = s
      .bands(d, KOCHI)
      .map((b) => (s.basis === "sun" ? `${b.label}（高知 11/30：${hm(b.from)}〜${hm(b.to)}）` : `${b.label}`))
      .join("、");
    return `| \`${s.id}\` | ${s.label} | ${kind} | ${s.covers ? "覆う" : "—"} | ${bands} | ${s.note} |`;
  });
  return ["| ID | 名前 | 基準 | 一日を覆うか | 区切り | 定義・出どころ |", "|---|---|---|---|---|---|", ...rows].join("\n");
}
describe("定義書", () => {
  it("docs/time-bands.md の3章の表は、コードの登録と同じ（TIME_BANDS_WRITE=1 で書き直す）", () => {
    const doc = readFileSync(DOC, "utf8");
    const a = doc.indexOf(START);
    const b = doc.indexOf(END);
    expect(a).toBeGreaterThan(0);
    const next = `${doc.slice(0, a + START.length)}\n${generated()}\n${doc.slice(b)}`;
    if (process.env.TIME_BANDS_WRITE) writeFileSync(DOC, next);
    expect(doc.slice(a + START.length, b).trim()).toBe(generated());
  });
});

describe("古い入れ方を使わない（11/30 の独立レビュー）", () => {
  it("1時間の値を区切りに入れるのは hoursOf だけ（hoursIn は消した）", async () => {
    const { execSync } = await import("node:child_process");
    const hits = execSync("grep -rln 'hoursIn(' src shared worker || true", { encoding: "utf8" }).trim();
    expect(hits).toBe("");
  });
});
