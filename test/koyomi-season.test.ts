// 暦の季節（shared/koyomiSeason.ts）と二十四節気の表（shared/solarTerms.ts NAOJ_SOLAR_TERMS）。12/19 渡辺さん「まずは定義と正本から」。
import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates";
import { KOYOMI_PARTS, KOYOMI_PREFIX, KOYOMI_REFS, koyomiSeasonOf } from "../shared/koyomiSeason";
import { seasonOf } from "../shared/seasonCalendar";
import {
  NAOJ_SOLAR_TERMS, NAOJ_TERMS, SOLAR_TERMS, SOLAR_TERM_SOURCES, type SolarTermSources, calendarDays, computedSolarTermMs, solarTermOf, solarTermOn,
} from "../shared/solarTerms";

const jstMs = (y: string, v: string) => Date.parse(`${y}-${v.slice(0, 5)}T${v.slice(6)}:00+09:00`);

describe("二十四節気の表（暦要項）", () => {
  it("どの年も 24 個で、日時は 1 年の中で増えていく", () => {
    for (const [y, row] of Object.entries(NAOJ_SOLAR_TERMS)) {
      expect(row).toHaveLength(24);
      for (let i = 1; i < 24; i++) expect(jstMs(y, row[i])).toBeGreaterThan(jstMs(y, row[i - 1]));
    }
  });
  it("写した 96 個は、どれも計算と 2 分以内（写し違いの見張り。2024〜2027 年の最大は 1 分）", () => {
    for (const [y, row] of Object.entries(NAOJ_SOLAR_TERMS))
      SOLAR_TERMS.forEach((t, i) => {
        const ms = computedSolarTermMs(+y, t.id);
        expect(ms, `${y} ${t.ja}`).not.toBeNull();
        expect(Math.abs((ms as number) - jstMs(y, row[i])) / 60_000, `${y} ${t.ja}`).toBeLessThanOrEqual(2);
      });
  });
  it("冬至の札が読む 4 つの表は、24 個の表から作ったもの（正本は 1 つ）", () => {
    expect(NAOJ_TERMS[2025]).toEqual({ spring: "2025-03-20 18:01", summer: "2025-06-21 11:42", autumn: "2025-09-23 03:19", winter: "2025-12-22 00:03" });
    expect(NAOJ_TERMS[2024].winter).toBe("2024-12-21 18:21");
    expect(Object.keys(NAOJ_TERMS)).toEqual(Object.keys(NAOJ_SOLAR_TERMS));
  });
  it("表の無い年は計算で、1900〜2100 年のどの節気もその年の中に見つかる", () => {
    for (let y = 1900; y <= 2100; y++)
      for (const t of SOLAR_TERMS) {
        const m = solarTermOf(y, t.id);
        expect(m, `${y} ${t.ja}`).not.toBeNull();
        expect(m?.approx.slice(0, 4)).toBe(String(y));
      }
    expect(solarTermOf(2030, "rikka")?.source).toBe("computed");
    expect(solarTermOf(2026, "rikka")).toMatchObject({ source: "naoj", date: "2026-05-05", at: "20:49" });
  });
  it("節気の日を引ける（冬至 2026-12-22、ふつうの日は null）", () => {
    expect(solarTermOn("2026-12-22")?.ja).toBe("冬至");
    expect(solarTermOn("2026-02-04")?.ja).toBe("立春");
    expect(solarTermOn("2026-12-19")).toBeNull();
  });
});

describe("暦の季節の定義", () => {
  it("12 の呼び名は、どれも節（視黄経が 30 度の倍数＋15 度）から始まり、出典がある", () => {
    expect(KOYOMI_PARTS).toHaveLength(12);
    for (const p of KOYOMI_PARTS) {
      const t = SOLAR_TERMS.find((s) => s.id === p.from);
      expect(t?.lon ? t.lon % 30 : -1, p.name).toBe(15);
      expect(p.refs.length, p.name).toBeGreaterThanOrEqual(2);
      expect(p.refs.some((r) => r !== "origami"), `${p.name} は補いの資料だけではない`).toBe(true);
      for (const r of p.refs) expect(KOYOMI_REFS[r]).toBeTruthy();
    }
    expect(KOYOMI_PARTS.filter((p) => p.part === "初").map((p) => p.from)).toEqual(["risshun", "rikka", "risshu", "rittou"]);
    expect(KOYOMI_PREFIX).toBe("暦の上では");
  });
  it("2024 年 3 月〜2027 年 12 月の毎日：呼び名の期間に入り、呼び名は 1 年の順に切れ目なく続く", () => {
    let d = "2024-03-01";
    let prev = koyomiSeasonOf(d);
    let changes = 0;
    while (d <= "2027-12-31") {
      const k = koyomiSeasonOf(d);
      expect(k.kind, d).toBe("ok");
      if (k.kind !== "ok" || prev.kind !== "ok") break;
      expect(k.from <= d && d < k.to, d).toBe(true);
      expect(k.seasonFrom <= k.from && k.to <= k.seasonTo, d).toBe(true);
      if (k.part !== prev.part) {
        changes++;
        const before = prev.part;
        const i = KOYOMI_PARTS.findIndex((p) => p.name === before);
        expect(k.part, d).toBe(KOYOMI_PARTS[(i + 1) % 12].name);
        expect(k.from, d).toBe(d);
        expect(prev.to, d).toBe(d);
        expect(solarTermOn(d)?.ja).toBe(k.fromTerm);
      }
      expect(k.differsFromMeteo).toBe(seasonOf(d).name !== k.season);
      prev = k;
      d = addDays(d, 1);
    }
    expect(changes).toBeGreaterThan(40);
  });
  it("初夏 2026 は立夏 5/5 から芒種 6/6 の前の日まで、暦の夏は 5/5〜8/6", () => {
    expect(koyomiSeasonOf("2026-05-20")).toMatchObject({ part: "初夏", season: "夏", from: "2026-05-05", to: "2026-06-06", fromTerm: "立夏", toTerm: "芒種", seasonFrom: "2026-05-05", seasonTo: "2026-08-07" });
    expect(koyomiSeasonOf("2026-05-04")).toMatchObject({ part: "晩春", season: "春" });
    expect(koyomiSeasonOf("2026-06-06")).toMatchObject({ part: "仲夏" });
  });
  it("晩冬は小寒から立春の前の日までで、冬は前の年の立冬から", () => {
    expect(koyomiSeasonOf("2026-01-20")).toMatchObject({ part: "晩冬", season: "冬", from: "2026-01-05", to: "2026-02-04", seasonFrom: "2025-11-07", seasonTo: "2026-02-04" });
    expect(koyomiSeasonOf("2026-12-31")).toMatchObject({ part: "仲冬", from: "2026-12-07", to: "2027-01-05", seasonFrom: "2026-11-07", seasonTo: "2027-02-04" });
  });
  it("2026 年に 2 つの季節名が食い違う日は 101 日（立春・立夏・立秋・立冬からそれぞれ月末まで）", () => {
    let n = 0;
    for (let d = "2026-01-01"; d <= "2026-12-31"; d = addDays(d, 1)) {
      const k = koyomiSeasonOf(d);
      if (k.kind === "ok" && k.differsFromMeteo) {
        n++;
        expect(["02", "05", "08", "11"]).toContain(d.slice(5, 7));
      }
    }
    expect(n).toBe(101);
  });
});

describe("暦の季節：日付を決められない境目と、計算できないとき", () => {
  // 表を空にし、2030 年の立夏だけ日本時間 0 時 1 分にずらす。
  const rikka = Date.parse("2030-05-06T00:01:00+09:00");
  const fake: SolarTermSources = {
    table: {},
    compute: (y, id) => (y === 2030 && id === "rikka" ? rikka : SOLAR_TERM_SOURCES.compute(y, id)),
  };
  it("その境目の前後 1 日は言わない", () => {
    expect(solarTermOf(2030, "rikka", fake)).toMatchObject({ date: null, approx: "2030-05-06" });
    for (const d of ["2030-05-05", "2030-05-06", "2030-05-07"]) expect(koyomiSeasonOf(d, fake).kind, d).toBe("undetermined");
  });
  it("境目が期間の端になる日も言わない（初夏・晩春・暦の夏の期間が決まらない）", () => {
    expect(koyomiSeasonOf("2030-05-20", fake).kind).toBe("undetermined");
    expect(koyomiSeasonOf("2030-04-20", fake).kind).toBe("undetermined");
    expect(koyomiSeasonOf("2030-07-20", fake).kind).toBe("undetermined");
  });
  it("境目に関わらない日は言える", () => {
    expect(koyomiSeasonOf("2030-09-20", fake)).toMatchObject({ kind: "ok", part: "仲秋", source: "computed" });
    expect(calendarDays("2030-05-06", "2030-09-20")).toBeGreaterThan(1);
  });
  it("計算できなければ failed", () => {
    const broken: SolarTermSources = { table: {}, compute: () => null };
    expect(koyomiSeasonOf("2030-05-20", broken).kind).toBe("failed");
  });
});
